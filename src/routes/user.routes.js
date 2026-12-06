import {Router} from "express"
import authenticateJWT from "../middlewares/authenticate_jwt.middleware.js";
import userController from "../controllers/user.controller.js";
import userMiddleware from "../middlewares/user.middleware.js";

const router = Router();


router.get('/user-data', authenticateJWT, userController.fetchProfileData);
router.get("/my-profile", authenticateJWT, userController.myProfile);
router.put("/edit-profile", authenticateJWT, userMiddleware.editProfile, userController.editProfile)


export default router