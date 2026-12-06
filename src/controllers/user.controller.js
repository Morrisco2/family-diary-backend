import statusCode from "../constants/statusCode.js";
import appError from "../exceptions/appError.js";
import successResponse from "../exceptions/successResponse.js";
import { findUserByEmail } from "../services/user.services.js";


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
        console.log("edit profile route hitted");
        
    }
}


export default userController