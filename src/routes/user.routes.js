import {Router} from "express"
import authenticateJWT from "../middlewares/authenticate_jwt.middleware.js";
import userController from "../controllers/user.controller.js";
import userMiddleware from "../middlewares/user.middleware.js";

const router = Router();

router.use(authenticateJWT)
router.get('/user-data', userController.fetchProfileData);
router.get("/my-profile", userController.myProfile);
router.put("/edit-profile", userMiddleware.editProfile, userController.editProfile)
router.post("/support", userMiddleware.contactSupport, userController.contactSupport)

export default router