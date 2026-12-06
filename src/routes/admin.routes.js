import { Router } from "express";
import userController from "../controllers/user.controller.js";
import authenticateJWT from "../middlewares/authenticate_jwt.middleware.js";

const router = Router()
router.use(authenticateJWT)
// router.post("/support", userController.contactSupport);

export default router