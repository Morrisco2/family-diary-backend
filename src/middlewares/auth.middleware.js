import validateRequest from "./security/validateRequest.js";
import { registerUserSchema, loginUserSchema, resetPasswordSendTokenSchema } from "../validations/user.validation.js";

const authMiddleware = {
    registerMiddleware: validateRequest(registerUserSchema),
    loginMiddleware: validateRequest(loginUserSchema),
    resetPasswordSendTokenMiddleware: validateRequest(resetPasswordSendTokenSchema)
};

export default authMiddleware;