import mongoose from "mongoose";
import Families from "../models/createFamily.model.js";
import Notification from "../models/notification.model.js";
import notificationCountSocket from "../utils/notificationCountSocket.js";
import notificationRemovalSocket from "../utils/notificationRemovalSocket.js";

// export const createFamily = async (familyData) => {
//     const family = await Families.create(familyData)
//     return family
// };



export const createFamily = async (familyData) => {

    const existingActiveFamily = await Families.findOne({
        members: {
            $elemMatch: {
                user: familyData.leader.id,
                activeFamily: "active"
            }
        }
    }).select("_id");

    // Preserve the existing active family if one exists.
    const activeFamilyStatus = existingActiveFamily
        ? "inactive"
        : "active";

    // Create the new family and automatically add
    // the creator as its first approved member.
    const family = await Families.create({
        ...familyData,

        members: [
            {
                user: familyData.leader.id,
                status: "approved",
                activeFamily: activeFamilyStatus,
                requestedAt: new Date(),
                approvedAt: new Date()
            }
        ]
    });

    return family;
};



export const fetchFamilies = async () => {
    const families = await Families.find();
    return families
};


export const findOneFamily = async (familyName) => {
    const family = await Families.findOne(familyName);
    return family
}


export const joinFamily = async (familyId, userId) => {
    let family = await Families.findById(familyId).select("members");

    if (!family) {
        return { notFound: true };
    }

    const existingMember = family.members.find(
        (member) => member.user?.toString() === userId.toString()
    );

    if (existingMember) {
        return { existingMember };
    }

    family = await Families.findOneAndUpdate(
        {
            _id: familyId,
            "members.user": { $ne: userId }
        },
        {
            $push: {
                members: {
                    user: userId,
                    status: "pending"
                }
            }
        },
        {
            new: true,
            runValidators: true
        }
    );

    if (family) {
        return { family };
    }

    const latestFamily = await Families.findById(familyId).select("members");

    if (!latestFamily) {
        return { notFound: true };
    }

    const newlyExistingMember = latestFamily.members.find(
        (member) => member.user?.toString() === userId.toString()
    );

    if (newlyExistingMember) {
        return { existingMember: newlyExistingMember };
    }

    return { failed: true };
};


export const getFamilyMembership = async (userId) => {
    const families = await Families.find({
        $or: [
            {
                "leader.id": userId
            },
            {
                members: {
                    $elemMatch: {
                        user: userId,
                        status: "approved"
                    }
                }
            },
            {
                members: {
                    $elemMatch: {
                        user: userId,
                        status: "pending"
                    }
                }
            }
        ]
    }).select("_id familyName leader members");

    return families;
};



export const updateFamilyMemberStatus = async (
    familyId,
    userId,
    action
) => {

    if (!["approved", "rejected"].includes(action)) {
        return { invalidAction: true };
    }

    // APPROVE MEMBER
    if (action === "approved") {

        // Check whether the user already has an approved membership
        // and whether the user is already a family leader.
        const [previouslyApprovedFamily, existingLeaderFamily] =
            await Promise.all([
                Families.findOne({
                    members: {
                        $elemMatch: {
                            user: userId,
                            status: "approved"
                        }
                    }
                }).select("_id"),

                Families.findOne({
                    "leader.id": userId
                }).select("_id")
            ]);

        // Determine the active family status
        const activeFamily =
            previouslyApprovedFamily || existingLeaderFamily
                ? "inactive"
                : "active";

        // Approve the member and assign active family status
        const family = await Families.findOneAndUpdate(
            {
                _id: familyId,
                members: {
                    $elemMatch: {
                        user: userId,
                        status: "pending"
                    }
                }
            },
            {
                $set: {
                    "members.$.status": "approved",
                    "members.$.approvedAt": new Date(),
                    "members.$.activeFamily": activeFamily
                }
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (family) {
            const approvedMember = family.members.find(
                (member) =>
                    member.user?.toString() === userId.toString()
            );

            return {
                family,
                member: approvedMember,
                approved: true,
                activeFamily
            };
        }
    }

    // REJECT MEMBER
    if (action === "rejected") {

        const family = await Families.findOneAndUpdate(
            {
                _id: familyId,
                members: {
                    $elemMatch: {
                        user: userId,
                        status: "pending"
                    }
                }
            },
            {
                $pull: {
                    members: {
                        user: userId,
                        status: "pending"
                    }
                }
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (family) {
            return { family, rejected: true };
        }
    }

    // DETERMINE WHY THE OPERATION DID NOT SUCCEED
    const existingFamily = await Families.findById(familyId)
        .select("members");

    if (!existingFamily) {
        return { notFound: true };
    }

    const existingMember = existingFamily.members.find(
        (member) =>
            member.user?.toString() === userId.toString()
    );

    if (!existingMember) {
        return { memberNotFound: true };
    }

    if (existingMember.status !== "pending") {
        return {
            alreadyProcessed: true,
            existingMember
        };
    }

    return { failed: true };
};


// RETRIVE FAMILY USING LEADER ID AND THE REQUEST SENDER'S ID
export const findFamilyByLeaderAndMember = async (leaderId, senderId) => {
    const family = await Families.findOne({
        "leader.id": leaderId,
        "members.user": senderId
    }).select("_id familyName leader members");

    return family;
};


// Cancel a pending family membership request
export const cancelFamilyRequest = async ({
    familyId,
    userId,
    familyName
}) => {
    try {
        // Find the family and verify its name
        const family = await Families.findOne({
            _id: familyId,
            familyName
        }).select("familyName leader members");

        if (!family) {
            return { notFound: true };
        }

        // Ensure the requesting user has a pending request

        const pendingMember = family.members.find(
            (member) =>
                member.user &&
                member.user.toString() === userId.toString() &&
                member.status === "pending"
        );

        if (!pendingMember) {
            return { notPending: true };
        }

        // Remove only the requesting user's pending membership record
        const updatedFamily = await Families.findOneAndUpdate(
            {
                _id: familyId,
                familyName,
                members: {
                    $elemMatch: {
                        user: userId,
                        status: "pending"
                    }
                }
            },
            {
                $pull: {
                    members: {
                        user: userId,
                        status: "pending"
                    }
                }
            },
            { new: true }
        ).select("familyName leader");

        // Handle a possible concurrent change to the membership request
        if (!updatedFamily) {
            return { notPending: true };
        }


        // Identify the family leader
        const leaderId = updatedFamily.leader?.id;

        // Delete the membership-request notification sent to the leader
        let deletedNotificationCount = 0;

        if (leaderId) {
            const notificationQuery = {
                recipientType: "individual",
                user: leaderId,
                sender: userId,
                relatedId: familyId,
                type: "MEMBER_CONFIRMATION",
                confirmMember: true
            };

            // Fetch the IDs of notifications to be removed
            const notificationsToDelete = await Notification.find(
                notificationQuery
            ).select("_id").lean();

            const notificationIds = notificationsToDelete.map(
                (notification) => notification._id
            );

            // Delete the matching notifications
            const notificationResult = await Notification.deleteMany(
                notificationQuery
            );

            deletedNotificationCount =
                notificationResult.deletedCount || 0;

            // Notify the leader's notification list to remove these notifications
            if (deletedNotificationCount > 0 && notificationIds.length > 0) {
                notificationRemovalSocket(
                    [leaderId],
                    notificationIds
                );

                // Update the leader's unread notification badge
                notificationCountSocket([leaderId]);
            }
        }


        return {
            success: true,
            family: updatedFamily,
            deletedNotificationCount
        };

    } catch (error) {
        console.error("Cancel family request service error:", error);
        throw error;
    }
};
export const findPendingFamilyMemberRequest = async (
    familyId,
    leaderId,
    senderId
) => {

    const family = await Families.findOne({
        _id: familyId,
        "leader.id": leaderId,
        members: {
            $elemMatch: {
                user: senderId,
                status: "pending"
            }
        }
    });

    return family;
};

export const findFamilyMemberRequest = async (
    leaderId,
    familyId,
    memberId
) => {
    const family = await Families.findOne({
        _id: familyId,
        "leader.id": leaderId
    }).select("_id familyName leader members");

    if (!family) {
        return { notFound: true };
    }

    const existingMember = family.members?.find(
        (member) =>
            member.user &&
            String(member.user) === String(memberId)
    );

    if (!existingMember) {
        return {
            memberNotFound: true,
            family
        };
    }

    if (existingMember.status !== "pending") {
        return {
            alreadyProcessed: true,
            existingMember,
            family
        };
    }

    return {
        success: true,
        family,
        existingMember,
        pending: true
    };
};



export const switchActiveFamily = async (familyId, userId) => {

    const session = await mongoose.startSession();

    try {
        let updatedFamily;

        await session.withTransaction(async () => {

            // Check that the selected family exists and
            // the user has an approved membership.
            const newFamily = await Families.findOne({
                _id: familyId,
                members: {
                    $elemMatch: {
                        user: userId,
                        status: "approved"
                    }
                }
            }).session(session);

            if (!newFamily) {
                throw new Error("FAMILY_MEMBERSHIP_NOT_FOUND");
            }

            // Deactivate the user's currently active family
            await Families.updateMany(
                {
                    members: {
                        $elemMatch: {
                            user: userId,
                            activeFamily: "active"
                        }
                    }
                },
                {
                    $set: {
                        "members.$[member].activeFamily": "inactive"
                    }
                },
                {
                    arrayFilters: [
                        {
                            "member.user": userId,
                            "member.activeFamily": "active"
                        }
                    ],
                    session
                }
            );

            // Activate the newly selected family
            updatedFamily = await Families.findOneAndUpdate(
                {
                    _id: familyId,
                    members: {
                        $elemMatch: {
                            user: userId,
                            status: "approved"
                        }
                    }
                },
                {
                    $set: {
                        "members.$[member].activeFamily": "active"
                    }
                },
                {
                    arrayFilters: [
                        {
                            "member.user": userId,
                            "member.status": "approved"
                        }
                    ],
                    new: true,
                    runValidators: true,
                    session
                }
            );

            if (!updatedFamily) {
                throw new Error("FAMILY_SWITCH_FAILED");
            }
        });

        return {
            success: true,
            family: updatedFamily
        };

    } catch (error) {

        if (error.message === "FAMILY_MEMBERSHIP_NOT_FOUND") {
            return { membershipNotFound: true };
        }

        if (error.message === "FAMILY_SWITCH_FAILED") {
            return { failed: true };
        }

        throw error;

    } finally {
        await session.endSession();
    }
};
