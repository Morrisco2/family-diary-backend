import { getIO } from "../config/socket.js";

const asId = (value) => String(value?._id || value?.id || value);

const notificationRemovalSocket = (userIds, notificationIds) => {
    try {
        const io = getIO();

        const recipients = [...new Set(userIds.map(asId))];
        const ids = [...new Set(notificationIds.map(asId))];

        if (!ids.length) return;

        const payload = {
            notificationIds: ids,
            reason: "deleted"
        };

        for (const userId of recipients) {
            io.to(`user:${userId}`).emit(
                "removeNotification",
                payload
            );
        }
    } catch (error) {
        if (error.message?.includes("not been initialized")) return;

        console.error(
            "Notification removal socket error:",
            error.message
        );
    }
};

export default notificationRemovalSocket;
