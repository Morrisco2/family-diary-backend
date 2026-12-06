import { contactSupportSchema, editProfileSchema } from "../validations/user.validation.js";
import validateRequest from "./security/validateRequest.js";

const userMiddleware = {
    editProfile: validateRequest(editProfileSchema),
    contactSupport: validateRequest(contactSupportSchema)
}


export default userMiddleware