import statusCode from "../constants/statusCode.js";
import appError from "../exceptions/appError.js";
import successResponse from "../exceptions/successResponse.js";
import User from "../models/user.model.js";
import mongoose from "mongoose";
import {
    cancelFamilyRequest,
    createFamily,
    fetchFamilies,
    findFamilyByLeaderAndMember,
    findFamilyMemberRequest,
    findPendingFamilyMemberRequest,
    getFamilyMembership,
    joinFamily,
    switchActiveFamily,
    updateFamilyMemberStatus
} from "../services/family.services.js";
import familyEventServices from "../services/familyEvent.services.js";
import { createIndividualNotification, createFamilyNotification, updateNotificationConfirmMember } from "../services/notification.services.js";
import { findUserById, updateUser } from "../services/user.services.js";
import sendAppNotificationEmail from "../utils/emailHelpers.js";
import birthdayServices from "../services/birthday.services.js";
import { updateFamilyEventParamsSchema } from "../validations/family.validate.js";


const familyController = {

    // CREATE FAMILY CONTROLLER

    createFamily: async (req, res, next) => {
        const { id, username, imageUrl } = req.user;

        const { familyName } = req.body;

        if (!id || !username) {
            return next(
                new appError(
                    "the user details is missing in the request",
                    statusCode.BAD_REQUEST
                )
            );
        }

        const userData = {
            id,
            name: username,
            imageUrl: imageUrl
        };

        try {
            const leader = await findUserById(id);

            if (!leader) {
                return next(
                    new appError(
                        "You are not registered!",
                        statusCode.FORBIDDEN
                    )
                );
            }

            const familyData = {
                familyName: familyName,
                leader: { ...userData },
            };

            const createNewFamily = await createFamily(familyData);

            if (!createNewFamily) {
                return next(
                    new appError(
                        "could not create family, please try again",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            const userRole = {
                id: id,
                role: "leader",
            };

            const updateRole = await updateUser(userRole);

            return successResponse(
                res,
                createNewFamily,
                "family created successfully",
                statusCode.CREATED
            );

        } catch (error) {
            console.error("CREATE FAMILY ERROR:", error);

            if (error.code === 11000) {
                const duplicatedField = Object.keys(
                    error.keyPattern || {}
                )[0];

                if (duplicatedField === "familyName") {
                    return next(
                        new appError(
                            `Family name "${familyName}" already exists. Please choose another name.`,
                            statusCode.CONFLICT
                        )
                    );
                }

                return next(
                    new appError(
                        `Duplicate value detected in ${duplicatedField || "a unique field"}.`,
                        statusCode.CONFLICT
                    )
                );
            }

            if (error.name === "ValidationError") {
                return next(
                    new appError(
                        error.message,
                        statusCode.BAD_REQUEST
                    )
                );
            }

            return next(
                new appError(
                    "Failed to create family, please try again.",
                    statusCode.INTERNAL_SERVER_ERROR
                )
            );
        }
    },



    // FETCH FAMILIES
    fetchFamilies: async (req, res, next) => {
        console.log("fetch family route hitted");

        try {
            const families = await fetchFamilies();

            const configFamily = {
                familyName: families.familyName,
                leaderName: families.leader.name,
                leaderImg: ""
            };

            return successResponse(
                res,
                configFamily,
                "families fetched successfully"
            );

        } catch (error) {
            return next(
                new appError(
                    "failed to fetch available families",
                    statusCode.INTERNAL_SERVER_ERROR
                )
            );
        }
    },



    joinFamily: async (req, res, next) => {
        console.log("This is the join family controller");

        const { familyId } = req.body;
        const { id } = req.user || {};

        if (!familyId) {
            return next(
                new appError(
                    "Please select a family to join",
                    statusCode.BAD_REQUEST
                )
            );
        }

        if (!id) {
            return next(
                new appError(
                    "Make sure you are logged in before joining a family",
                    statusCode.UNAUTHORISED
                )
            );
        }

        try {
            const result = await joinFamily(familyId, id);

            // Family does not exist
            if (result.notFound) {
                return next(
                    new appError(
                        "The family you are trying to join could not be found",
                        statusCode.NOT_FOUND
                    )
                );
            }

            // User already has a membership record
            if (result.existingMember) {
                const { status } = result.existingMember;

                if (status === "approved") {
                    return next(
                        new appError(
                            "You are already a member of this family",
                            statusCode.CONFLICT
                        )
                    );
                }

                if (status === "pending") {
                    return next(
                        new appError(
                            "Your request to join this family is already pending approval. Please wait for the family administrator to review your request.",
                            statusCode.CONFLICT
                        )
                    );
                }

                if (status === "rejected") {
                    return next(
                        new appError(
                            "Your previous request to join this family was declined. Please contact the family administrator for further assistance.",
                            statusCode.FORBIDDEN
                        )
                    );
                }

                return next(
                    new appError(
                        "You already have a membership record for this family",
                        statusCode.CONFLICT
                    )
                );
            }

            if (result.failed || !result.family) {
                return next(
                    new appError(
                        "Unable to process your request to join this family. Please try again.",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            // The join request has been successfully submitted.
            // Retrieve the requesting user's actual details.
            try {
                const requestingUser = await findUserById(id);

                if (!requestingUser) {
                    console.error(
                        "Unable to retrieve requesting user details for notification."
                    );
                } else {
                    const family = result.family;

                    const leaderId =
                        family.leader?.id ||
                        family.leader?._id;

                    if (
                        leaderId &&
                        String(leaderId) !== String(id)
                    ) {
                        const requesterName =
                            requestingUser.username ||
                            requestingUser.name ||
                            [
                                requestingUser.firstName,
                                requestingUser.lastName
                            ].filter(Boolean).join(" ") ||
                            "A user";

                        const familyName =
                            family.familyName || "your family";

                        const notificationTitle =
                            "New Family Membership Request";

                        const notificationMessage =
                            `${requesterName} wants to join ${familyName}. Please review this membership request and either reject or confirm the request using the buttons below.`;

                        // Send the in-app notification first.
                        await createIndividualNotification({
                            userId: leaderId,
                            senderId: id,
                            title: notificationTitle,
                            text: notificationMessage,
                            type: "MEMBER_CONFIRMATION",
                            relatedId: family._id,
                            confirmMember: true
                        });

                        console.log(
                            "Membership request notification sent to family leader."
                        );

                        // Send the email notification in the background.
                        // The controller does not wait for email delivery.
                        findUserById(leaderId)
                            .then((leader) => {
                                if (!leader) {
                                    console.error(
                                        "Unable to retrieve family leader for email notification."
                                    );
                                    return;
                                }

                                return sendAppNotificationEmail({
                                    recipient: leader,

                                    notification: {
                                        title: notificationTitle,
                                        message: `${requesterName} wants to join ${familyName}. Please review this membership request and either reject or confirm the request through your family diary dashboard notification`,

                                    },

                                    actionText: "Review Membership Request",

                                    actionUrl: `${process.env.CLIENT_URL}/dashboard/notification`,

                                    familyName
                                });
                            })
                            .catch((emailError) => {
                                console.error(
                                    "Membership request email notification failed:",
                                    emailError.message
                                );
                            });

                    } else {
                        console.error(
                            "Family leader ID unavailable or matches the requesting user."
                        );
                    }
                }

            } catch (notificationError) {
                // Do not undo the membership request if notification delivery fails.
                console.error(
                    "Membership request notification error:",
                    notificationError.message
                );
            }

            return successResponse(
                res,
                result.family,
                "Your request to join this family has been submitted successfully"
            );

        } catch (error) {
            console.error("Join family controller error:", error);

            return next(
                new appError(
                    "An internal error occurred while processing your request",
                    statusCode.INTERNAL_SERVER_ERROR
                )
            );
        }
    },



    // CHECK IF USER IS A MEMBER OF A FAMILY

    getMyFamilyMembership: async (req, res, next) => {
        console.log("get family membership route hitted");

        const { id } = req.user || {};

        if (!id) {
            return next(
                new appError(
                    "Authentication required",
                    statusCode.UNAUTHORISED
                )
            );
        }

        try {
            const families = await getFamilyMembership(id);

            // Extract all unique leader IDs from the families array
            const leaderIds = families
                .map((family) => family.leader?.id)
                .filter(Boolean);

            // Fetch all matching users from the users collection
            const leaderUsers = await User.find({
                _id: { $in: leaderIds }
            })
                .select("-password -__v")
                .lean();

            // Create a lookup map keyed by user ID
            const leaderMap = leaderUsers.reduce((acc, user) => {
                acc[user._id.toString()] = user;
                return acc;
            }, {});

            const enrichedFamilies = families.map((family) => {
                const familyObj = family.toObject
                    ? family.toObject()
                    : family;

                const leaderIdStr =
                    familyObj.leader?.id?.toString();

                const fullUserData =
                    leaderMap[leaderIdStr] || {};

                return {
                    ...familyObj,
                    leader: {
                        ...familyObj.leader,
                        ...fullUserData
                    }
                };
            });

            return successResponse(
                res,
                {
                    userId: id,
                    hasFamily: enrichedFamilies.length > 0,
                    families: enrichedFamilies
                },
                "Family membership checked successfully"
            );

        } catch (error) {
            console.error(
                "Family membership check error:",
                error
            );

            return next(
                new appError(
                    "Unable to verify your family membership",
                    statusCode.INTERNAL_SERVER_ERROR
                )
            );
        }
    },

    confirmNewMember: async (req, res, next) => {
        const { id } = req.user;
        const { senderId, notificationId, familyId } = req.body;


        try {


            const family = await findPendingFamilyMemberRequest(familyId, id, senderId)

            if (!family) {
                return next(
                    new appError(
                        "Family or pending membership request not found.",
                        statusCode.NOT_FOUND
                    )
                );
            }

            // Check the member's status in this specific family.
            const existingMember = family.members?.find(
                (member) =>
                    member.user &&
                    String(member.user) === String(senderId)
            );



            if (existingMember?.status === "approved") {
                return next(
                    new appError(
                        `This member has already been approved and is part of your family. member: ${existingMember.name}`,
                        statusCode.CONFLICT
                    )
                );
            }

            // Approve the member in the selected family only.
            const updateStatus = await updateFamilyMemberStatus(
                family._id,
                senderId,
                "approved"
            );

            if (
                !updateStatus ||
                updateStatus.invalidAction ||
                updateStatus.notFound ||
                updateStatus.memberNotFound ||
                updateStatus.alreadyProcessed ||
                !updateStatus.approved
            ) {
                return next(
                    new appError(
                        updateStatus?.message || "Unable to approve member",
                        statusCode.BAD_REQUEST
                    )
                );
            }

            // Update the membership-confirmation notification
            // only after the membership approval succeeds.
            try {
                if (notificationId) {
                    const notificationResult =
                        await updateNotificationConfirmMember({
                            notificationId,
                            leaderId: id,
                            senderId,
                            familyId: family._id
                        });

                    if (!notificationResult.success) {
                        console.error(
                            "Unable to update membership notification:",
                            notificationResult
                        );
                    }
                } else {
                    console.error(
                        "Notification ID was not provided for membership approval."
                    );
                }

            } catch (notificationError) {
                // Notification failure must not undo membership approval.
                console.error(
                    "Failed to update membership notification:",
                    notificationError.message
                );
            }

            const approvedMember = await findUserById(senderId);

            if (approvedMember?.email) {
                try {
                    await sendAppNotificationEmail({
                        recipient: approvedMember,
                        notification: {
                            title: "Membership Approved",
                            message: `Your request to join ${family.familyName} has been approved. You can now access your family dashboard and connect with your family members.`,
                        },
                        actionText: "Open Family Diary",
                        actionUrl: `${process.env.APP_URL}/dashboard`,
                        familyName: family.familyName,
                    });

                    console.log(
                        `Approval email sent to ${approvedMember.email}`
                    );

                } catch (emailError) {
                    // Email failure must not undo membership approval.
                    console.error(
                        "Failed to send approval email:",
                        emailError.message
                    );
                }
            }

            return successResponse(
                res,
                updateStatus,
                "Member approved successfully",
                statusCode.success
            );

        } catch (error) {
            return next(error);
        }
    },


    rejectNewMember: async (req, res, next) => {
        console.log("Reject family member route hit");

        const { id } = req.user || {};
        const { familyId, memberId } = req.body || {};

        if (!id) {
            return next(
                new appError(
                    "Please log in before rejecting a membership request.",
                    statusCode.UNAUTHORISED
                )
            );
        }

        if (!familyId || !memberId) {
            return next(
                new appError(
                    "Family ID and member ID are required.",
                    statusCode.BAD_REQUEST
                )
            );
        }

        if (String(id) === String(memberId)) {
            return next(
                new appError(
                    "You cannot reject your own membership request.",
                    statusCode.BAD_REQUEST
                )
            );
        }

        try {
            // Use the service to retrieve the family and
            // determine the membership request's current status.
            const membershipResult = await findFamilyMemberRequest(
                id,
                familyId,
                memberId
            );

            if (membershipResult.notFound) {
                return next(
                    new appError(
                        "Family or membership request not found.",
                        statusCode.NOT_FOUND
                    )
                );
            }

            if (membershipResult.memberNotFound) {
                return next(
                    new appError(
                        "No membership record was found for this user.",
                        statusCode.NOT_FOUND
                    )
                );
            }

            if (membershipResult.alreadyProcessed) {
                const existingMember =
                    membershipResult.existingMember;

                if (existingMember?.status === "approved") {
                    return next(
                        new appError(
                            "This member has already been approved and cannot be rejected as a pending request.",
                            statusCode.CONFLICT
                        )
                    );
                }

                return next(
                    new appError(
                        "This membership request has already been processed.",
                        statusCode.CONFLICT
                    )
                );
            }

            if (!membershipResult.success || !membershipResult.pending) {
                return next(
                    new appError(
                        "Unable to verify this membership request.",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            const family = membershipResult.family;

            // Retrieve the family name from the database.
            const familyName = family.familyName || "the family";


            const result = await cancelFamilyRequest({
                familyId: family._id,
                userId: memberId,
                familyName
            });

            if (result.notFound) {
                return next(
                    new appError(
                        "The family or membership request could not be found.",
                        statusCode.NOT_FOUND
                    )
                );
            }

            if (result.notPending) {
                return next(
                    new appError(
                        "This membership request has already been processed.",
                        statusCode.CONFLICT
                    )
                );
            }

            if (!result.success) {
                return next(
                    new appError(
                        "Unable to reject this membership request. Please try again.",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            // Retrieve the rejected user's details.
            const rejectedUser = await findUserById(memberId);

            if (rejectedUser) {
                const leader = await findUserById(id);

                const leaderName =
                    leader?.username ||
                    leader?.name ||
                    "The family leader";

                const notificationTitle =
                    "Family Membership Request Rejected";

                const notificationMessage =
                    `${leaderName} has rejected your request to join ${familyName}. You may contact the family leader for further information.`;

                // Send the in-app notification to the rejected user.
                try {
                    await createIndividualNotification({
                        userId: memberId,
                        senderId: id,
                        title: notificationTitle,
                        text: notificationMessage,
                        type: "MEMBER_REJECTION",
                        relatedId: family._id
                    });

                    console.log(
                        "Membership rejection notification sent to user."
                    );

                } catch (notificationError) {
                    console.error(
                        "Membership rejection in-app notification failed:",
                        notificationError.message
                    );
                }

                sendAppNotificationEmail({
                    recipient: rejectedUser,

                    notification: {
                        title: notificationTitle,
                        message: notificationMessage
                    },

                    actionText: "View Family Notifications",

                    actionUrl: `${process.env.CLIENT_URL}/dashboard/notification`,

                    familyName
                })
                    .catch((emailError) => {
                        console.error(
                            "Membership rejection email failed:",
                            emailError.message
                        );
                    });

            } else {
                console.error(
                    "Unable to retrieve rejected user details for notification."
                );
            }

            return successResponse(
                res,
                {
                    family: result.family,
                    rejectedMemberId: memberId,
                    deletedNotificationCount:
                        result.deletedNotificationCount
                },
                "The membership request has been rejected successfully."
            );

        } catch (error) {
            console.error(
                "Reject family member controller error:",
                error
            );

            return next(
                new appError(
                    "An internal error occurred while rejecting the membership request.",
                    statusCode.INTERNAL_SERVER_ERROR
                )
            );
        }
    },



    cancelRequest: async (req, res, next) => {
        console.log("Cancel request route hit");

        const { id, username } = req.user || {};
        const { familyId, familyName } = req.body || {};

        if (!id) {
            return next(
                new appError(
                    "Please log in before cancelling your membership request.",
                    statusCode.UNAUTHORISED
                )
            );
        }

        if (!familyId || !familyName) {
            return next(
                new appError(
                    "Family ID and family name are required.",
                    statusCode.BAD_REQUEST
                )
            );
        }

        try {
            const result = await cancelFamilyRequest({
                familyId,
                userId: id,
                familyName
            });

            // Family does not exist
            if (result.notFound) {
                return next(
                    new appError(
                        "The selected family could not be found.",
                        statusCode.NOT_FOUND
                    )
                );
            }

            // No pending request exists for this user
            if (result.notPending) {
                return next(
                    new appError(
                        "No pending membership request was found for this family.",
                        statusCode.CONFLICT
                    )
                );
            }

            if (!result.success) {
                return next(
                    new appError(
                        "Unable to cancel your membership request.",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            // Send cancellation email to the family leader in the background.
            // Do not wait for email delivery before responding to the user.
            try {
                const family = result.family;

                const leaderId =
                    family?.leader?.id ||
                    family?.leader?._id;

                if (
                    leaderId &&
                    String(leaderId) !== String(id)
                ) {
                    const requester = await findUserById(id);

                    const requesterName =
                        requester?.username ||
                        requester?.name ||
                        username ||
                        "A user";

                    findUserById(leaderId)
                        .then((leader) => {
                            if (!leader) {
                                console.error(
                                    "Unable to retrieve family leader for cancellation email."
                                );
                                return;
                            }

                            return sendAppNotificationEmail({
                                recipient: leader,

                                notification: {
                                    title: "Membership Request Cancelled",
                                    message: `${requesterName} has cancelled their pending request to join ${familyName}.`
                                },

                                actionText: "View Family Notifications",

                                actionUrl: `${process.env.CLIENT_URL}/dashboard/notification`,

                                familyName
                            });
                        })
                        .catch((emailError) => {
                            console.error(
                                "Membership cancellation email failed:",
                                emailError.message
                            );
                        });

                } else {
                    console.error(
                        "Family leader ID unavailable or matches the requesting user."
                    );
                }

            } catch (emailPreparationError) {
                // Cancellation has already succeeded.
                // Email preparation failure must not affect the response.
                console.error(
                    "Unable to prepare membership cancellation email:",
                    emailPreparationError.message
                );
            }

            return successResponse(
                res,
                {
                    family: result.family,
                    deletedNotificationCount:
                        result.deletedNotificationCount
                },
                "Your family membership request has been cancelled successfully."
            );

        } catch (error) {
            console.error("Cancel request controller error:", error);

            return next(
                new appError(
                    "An internal error occurred while cancelling your membership request.",
                    statusCode.INTERNAL_SERVER_ERROR
                )
            );
        }
    },

    switchFamily: async (req, res, next) => {
        try {
            const { familyId } = req.body || {};
            const userId = req.user?.id;

            if (!userId) {
                return next(
                    new appError(
                        "You must login before accessing this feature",
                        statusCode.UNAUTHORISED
                    )
                );
            }

            if (!familyId) {
                return next(
                    new appError(
                        "Family ID to switch to is required",
                        statusCode.BAD_REQUEST
                    )
                );
            }

            const result = await switchActiveFamily(familyId, userId);

            if (result?.membershipNotFound) {
                return next(
                    new appError(
                        "You are not an approved member of this family",
                        statusCode.UNAUTHORISED
                    )
                );
            }

            if (result?.failed) {
                return next(
                    new appError(
                        "Failed to switch family. Please try again.",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            if (!result?.success || !result?.family) {
                return next(
                    new appError(
                        "An unexpected error occurred while switching families",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            return successResponse(
                res,
                result,
                "Family successfully switched"
            );

        } catch (error) {
            return next(error);
        }
    },


    // createEvent: async (req, res, next) => {

    //     const { id } = req.user;
    //     const { familyId, ...eventData } = req.body;  const createDateInDeviceTimezone = (date, time) => {
    //     const localDate = new Date(`${date}T${time}:00`);

    //     if (Number.isNaN(localDate.getTime())) {
    //         return null;
    //     }

    //     return localDate;
    //     };        

    //     try {

    //         // Verify authenticated user information.
    //         if (!id) {
    //             return next(
    //                 new appError(
    //                     "Authenticated user information is missing.",
    //                     statusCode.BAD_REQUEST
    //                 )
    //             );
    //         }

    //         // Verify family ID.
    //         if (!familyId) {
    //             return next(
    //                 new appError(
    //                     "Family ID is required.",
    //                     statusCode.BAD_REQUEST
    //                 )
    //             );
    //         }

    //         // Create the family event.
    //         const newEvent = await familyEventServices.createFamilyEvent({
    //             familyId,
    //             userId: id,
    //             eventData
    //         });

    //         if (!newEvent) {
    //             return next(
    //                 new appError(
    //                     "Could not create event, please try again.",
    //                     statusCode.INTERNAL_SERVER_ERROR
    //                 )
    //             );
    //         }

    //         return successResponse(
    //             res,
    //             newEvent,
    //             "Event created successfully",
    //             statusCode.CREATED
    //         );

    //     } catch (error) {
    //         console.error("CREATE FAMILY EVENT ERROR:", error);
    //         return next(error);
    //     }
    // },

    createEvent: async (req, res, next) => {
        const { id } = req.user || {};
        const { familyId, ...eventData } = req.body || {};

        try {
            if (!id) {
                return next(
                    new appError(
                        "Authenticated user information is missing.",
                        statusCode.BAD_REQUEST
                    )
                );
            }

            if (!familyId) {
                return next(
                    new appError(
                        "Family ID is required.",
                        statusCode.BAD_REQUEST
                    )
                );
            }

            // 1. Create and persist the event first.
            const newEvent = await familyEventServices.createFamilyEvent({
                familyId,
                userId: id,
                eventData
            });

            if (!newEvent) {
                return next(
                    new appError(
                        "Could not create event, please try again.",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            // 2. Prepare notification details.
            const notificationTitle = "New Family Event";

            const eventTitle =
                newEvent.title || "A new family event";

            const eventDate = newEvent.startsAt
                ? new Date(newEvent.startsAt).toLocaleString(
                    "en-NG",
                    {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: newEvent.timezone || "Africa/Lagos"
                    }
                )
                : "Date not specified";

            const notificationMessage =
                `A new family event, "${eventTitle}", has been created. ` +
                `Date: ${eventDate}. ` +
                (newEvent.venue
                    ? `Venue: ${newEvent.venue}. `
                    : "") +
                "Open your Family Diary to view the event details.";

            void (async () => {
                try {
                    await createFamilyNotification({
                        familyId,
                        senderId: id,
                        title: notificationTitle,
                        text: notificationMessage,
                        type: "FAMILY_UPDATE",
                        relatedId: newEvent._id
                    });

                    console.log(
                        `Event notification published for family ${familyId}`
                    );

                } catch (notificationError) {
                    console.error(
                        "Event notification delivery failed:",
                        notificationError.message
                    );
                }
            })();

            // 4. Respond immediately without waiting for notifications.
            return successResponse(
                res,
                newEvent,
                "Event created successfully",
                statusCode.CREATED
            );

        } catch (error) {
            console.error("CREATE FAMILY EVENT ERROR:", error);
            return next(error);
        }
    },

    updateEvent: async (req, res, next) => {
        try {
            // Get event ID from route parameters.
            const { eventId } = req.params;


            // Get authenticated user ID.
            const userId = req.user?.id;
            const data = req.body

            // Ensure the user is authenticated.
            if (!userId) {
                throw new appError(
                    "Authentication required.",
                    statusCode.UNAUTHORISED
                );
            }

            // Validate event ID.
            if (!eventId || !mongoose.Types.ObjectId.isValid(eventId)) {
                throw new appError(
                    "A valid event ID is required.",
                    statusCode.BAD_REQUEST
                );
            }

            // Validate request parameters.
            const paramsValidation =
                updateFamilyEventParamsSchema.safeParse(req.params);

            if (!paramsValidation.success) {
                throw new appError(
                    paramsValidation.error.issues[0]?.message ||
                    "Invalid event ID.",
                    statusCode.BAD_REQUEST
                );
            }




            // Update event through the service.
            const updatedEvent = await familyEventServices.updateFamilyEvent({
                eventId: paramsValidation.data.eventId,
                userId,
                eventData: data,
            });

    
            return successResponse(res, updatedEvent, "Family event updated successfully.")

        } catch (error) {
            return next(error);
        }

    },

    fetchEvents: async (req, res, next) => {
        try {

            const { familyId } = req.query;
            const userId = req.user?.id;

            const events = await familyEventServices.fetchFamilyEvents({
                familyId,
                userId
            });

            return successResponse(
                res,
                { events },
                "Family events fetched successfully.",
                statusCode.OK
            );

        } catch (error) {
            next(error);
        }
    },

    fetchFamilyBirthdays: async (req, res, next) => {
        try {
            const { familyId } = req.query;
            const userId = req.user?.id;

            if (!familyId || !userId) {
                throw new appError(
                    "Family ID and authenticated user information are required.",
                    statusCode.BAD_REQUEST
                );
            }

            const birthdays =
                await birthdayServices.fetchFamilyBirthdays({
                    familyId,
                    userId,
                });


            return successResponse(res, birthdays, "Family birthdays fetched successfully.")
        } catch (error) {
            return next(error);
        }
    },



};

export default familyController;
