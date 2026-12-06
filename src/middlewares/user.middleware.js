import { editProfileSchema } from "../validations/user.validate.js";
import validateRequest from "./security/validateRequest.js";

const userMiddleware = {
    editProfile: validateRequest(editProfileSchema)
}


export default userMiddleware