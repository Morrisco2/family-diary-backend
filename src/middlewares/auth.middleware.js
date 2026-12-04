import validateRequest from "./security/validateRequest.js";
import {
    registerUserSchema, loginUserSchema,
    resetPasswordSendTokenSchema, resetPasswordConfirmTokenSchema,
    createNewPasswordSchema
} from "../validations/user.validation.js";

const authMiddleware = {
    registerMiddleware: validateRequest(registerUserSchema),
    loginMiddleware: validateRequest(loginUserSchema),
    resetPasswordSendTokenMiddleware: validateRequest(resetPasswordSendTokenSchema),
    resetPasswordtokenConfirmMiddleware: validateRequest(resetPasswordConfirmTokenSchema),
    createNewPasswordMiddleware: validateRequest(createNewPasswordSchema)
};

export default authMiddleware;