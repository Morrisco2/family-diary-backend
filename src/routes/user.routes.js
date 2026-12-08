import { Router } from "express"
import authenticateJWT from "../middlewares/authenticate_jwt.middleware.js";
import userController from "../controllers/user.controller.js";
import userMiddleware from "../middlewares/user.middleware.js";
import { uploadImage } from "../utils/imageUtils/multer.js";

const router = Router();

router.use(authenticateJWT)
router.get('/user-data', userController.fetchProfileData);
router.get("/my-profile", userController.myProfile);
router.put("/edit-profile", userMiddleware.editProfile, userController.editProfile)
router.post("/support", userMiddleware.contactSupport, userController.contactSupport);
router.put("/update-profile-image", uploadImage("image"), userController.updateProfileImage)

export default router