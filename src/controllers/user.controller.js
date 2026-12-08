import CONFIG from "../config/config.js";
import statusCode from "../constants/statusCode.js";
import appError from "../exceptions/appError.js";
import successResponse from "../exceptions/successResponse.js";
import { findUserByEmail, updateUser, findUserById } from "../services/user.services.js";
import sendAppNotificationEmail from "../utils/emailHelpers.js";
import { createIndividualNotification } from "../services/notification.services.js";
import { uploadAndSaveImage } from "../utils/imageUtils/ImageUpload.cloudinary.js";



const userController = {
    fetchProfileData: async (req, res, next) => {

        if (!req.user) {
            return next(new appError("please login first", statusCode.UNAUTHORISED))
        }

        successResponse(res, req.user, "user data fetched successfully", statusCode.SUCCESS)


    },

    myProfile: async (req, res, next) => {
        try {
            const { id, email } = req.user || {};

            if (!id || !email) {
                return next(
                    new appError(
                        "Please log in before accessing this profile.",
                        statusCode.UNAUTHORISED
                    )
                );
            }

            const user = await findUserByEmail(email);

            if (!user) {
                return next(
                    new appError(
                        "User profile not found.",
                        statusCode.NOT_FOUND
                    )
                );
            }

            const userProfile = {
                id: user._id,
                name: user.name || "",
                email: user.email || "",
                phone: user.phoneNumber || "",
                gender: user.gender || "",
                dob: user.dob || "",
                image: {
                    imageUrl: user.image?.imageUrl || "",
                },
            };

            return successResponse(res, userProfile, "Profile retrieved successfully.")


        } catch (error) {
            return next(error);
        }
    },
    editProfile: async (req, res, next) => {
        try {
            const { id, email } = req.user || {};

            if (!id || !email) {
                return next(
                    new appError(
                        "Please log in before updating your profile.",
                        statusCode.UNAUTHORISED
                    )
                );
            }

            const user = await findUserByEmail(email);

            if (!user) {
                return next(
                    new appError(
                        "User not found.",
                        statusCode.NOT_FOUND
                    )
                );
            }

            const {
                newName,
                newEmail,
                newPhoneNumber,
                newDob,
            } = req.body || {};

            const updateData = {};

            if (newName !== undefined) {
                updateData.name = newName;
            }

            if (newEmail !== undefined) {
                updateData.email = newEmail;
            }

            if (newPhoneNumber !== undefined) {
                updateData.phoneNumber = newPhoneNumber;
            }

            if (newDob !== undefined) {
                updateData.dob = newDob;
            }

            if (Object.keys(updateData).length === 0) {
                return next(
                    new appError(
                        "Please provide at least one profile field to update.",
                        statusCode.BAD_REQUEST
                    )
                );
            }

            const updatedUser = await updateUser({
                id,
                ...updateData,
            });

            if (!updatedUser) {
                return next(
                    new appError(
                        "Could not update your profile. Please try again.",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            return successResponse(
                res,
                updatedUser,
                "Profile updated successfully."
            );

        } catch (error) {
            return next(error);
        }
    },

    contactSupport: async (req, res, next) => {
        try {
            const { id, email } = req.user || {};
            const { message } = req.body || {};

            if (!id || !email) {
                return next(
                    new appError(
                        "Please log in before contacting support.",
                        statusCode.UNAUTHORISED
                    )
                );
            }

            if (typeof message !== "string" || !message.trim()) {
                return next(
                    new appError(
                        "Please describe your problem.",
                        statusCode.BAD_REQUEST
                    )
                );
            }

            const supportMessage = message.trim();

            const adminEmail = CONFIG.ENV.ADMIN_EMAIL;

            if (!adminEmail) {
                return next(
                    new appError(
                        "Support is unavailable at the moment. Please try again later.",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            const admin = await findUserByEmail(adminEmail);

            if (!admin) {
                return next(
                    new appError(
                        "Support is unavailable at the moment. Please try again later.",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            if (admin.role !== "admin") {
                console.error(
                    "Configured support email does not belong to an admin account."
                );

                return next(
                    new appError(
                        "Support is unavailable at the moment. Please try again later.",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            const sender = await findUserById(id);

            if (!sender) {
                return next(
                    new appError(
                        "Your account could not be verified. Please log in again.",
                        statusCode.NOT_FOUND
                    )
                );
            }

            const senderName =
                sender.username ||
                sender.name ||
                "A Family Diary user";

            const notificationTitle = "New Support Request";

            const notificationMessage =
                `email: ${sender.email}:
                
"message: ${message}"`;


            await createIndividualNotification({
                userId: admin._id,
                senderId: id,
                title: notificationTitle,
                text: notificationMessage,
                type: "SUPPORT_REQUEST"
            });


            sendAppNotificationEmail({
                recipient: admin,

                notification: {
                    title: notificationTitle,
                    message: supportMessage
                },

                actionText: "View Support Notifications",

                actionUrl:
                    `${process.env.CLIENT_URL}/dashboard/notification`,

                familyName: "Family Diary Support"
            })
                .catch((emailError) => {
                    console.error(
                        "Support request email failed:",
                        emailError.message
                    );
                });

            return successResponse(
                res,
                {
                    submitted: true
                },
                "Your support request has been submitted successfully."
            );

        } catch (error) {
            console.error(
                "Contact support controller error:",
                error
            );

            return next(error);
        }
    },
    updateProfileImage: async (req, res, next) => {
        try {
            const { id } = req.user || {};
            const uploadedFile = req.file || null;

            // Validate authenticated user
            if (!id) {
                return next(
                    new appError(
                        "Please log in before updating your profile image.",
                        statusCode.UNAUTHORISED
                    )
                );
            }

            // Validate uploaded image
            if (!uploadedFile) {
                return next(
                    new appError(
                        "Please select an image to upload.",
                        statusCode.BAD_REQUEST
                    )
                );
            }

            // Upload image to Cloudinary
            const cloudinaryResult = await uploadAndSaveImage(
                uploadedFile.buffer
            );

            if (
                !cloudinaryResult?.image_url ||
                !cloudinaryResult?.cloudinary_id
            ) {
                return next(
                    new appError(
                        "Image upload failed. Please try again.",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            // Prepare profile image data
            const profilePictureData = {
                imageUrl: cloudinaryResult.image_url,
                cloudinary_id: cloudinaryResult.cloudinary_id,
            };

            // Update user's profile image in the database
            const updatedUser = await User.findByIdAndUpdate(
                id,
                {
                    $set: {
                        image: profilePictureData,
                    },
                },
                {
                    new: true,
                    runValidators: true,
                }
            ).select("-password");

            if (!updatedUser) {
                return next(
                    new appError(
                        "User account not found.",
                        statusCode.NOT_FOUND
                    )
                );
            }

            // Return successful response
            return successResponse(
                res,
                updatedUser,
                "Profile image updated successfully.",
                statusCode.OK
            );

        } catch (error) {
            console.error("Update profile image error:", error);

            // Handle database connection errors
            if (
                error.name === "MongooseServerSelectionError" ||
                error.message?.includes("topology") ||
                error.message?.includes("ECONNREFUSED")
            ) {
                return next(
                    new appError(
                        "Database service is temporarily unavailable. Please try again later.",
                        statusCode.SERVICE_UNAVAILABLE
                    )
                );
            }

            // Handle unexpected errors
            return next(
                new appError(
                    error.message || "Unable to update profile image.",
                    statusCode.INTERNAL_SERVER_ERROR
                )
            );
        }
    },
}


export default userController