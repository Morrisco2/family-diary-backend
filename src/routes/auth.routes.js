import { Router } from "express";
import { uploadImage } from "../utils/imageUtils/multer.js";

// local import
import authController from "../controllers/auth.controller.js";
import authMiddelware from "../middlewares/auth.middleware.js";
import { authLimiter, loginLimiter, passwordResetLimiter } from "../middlewares/security/rateLimiter.js";

const router = Router()

// passport routes
router.get("/csrf", authController.csrfToken);
router.post("/refresh",  authController.refresh);
router.post('/register', authLimiter, uploadImage("image"), authMiddelware.registerMiddleware, authController.register);
router.post('/login',  authMiddelware.loginMiddleware, authController.login);
router.post("/logout", authLimiter, authController.logout);
router.patch("/reset-password/send-token", authMiddelware.resetPasswordSendTokenMiddleware, authController.resetPasswordSendToken );
router.patch("/reset-password/confirm-token", authMiddelware.resetPasswordtokenConfirmMiddleware, authController.resetPasswordTokenConfirm );
router.put("/reset-password/create-password", authMiddelware.createNewPasswordMiddleware, authController.createNewPassword)


export default router;