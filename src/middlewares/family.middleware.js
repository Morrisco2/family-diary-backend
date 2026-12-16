import statusCode from "../constants/statusCode.js";
import appError from "../exceptions/appError.js";
import { cancelRequestSchema, confirmMemberShema, createFamilyEventSchema, deleteEventSchema, familySchema, joinFamilySchema, updateFamilyEventSchema } from "../validations/family.validate.js";
import validateRequest from "./security/validateRequest.js";

const familyMiddleware = {
    createFamilyMiddleware: async (req, res, next) => {
        const familyName = req.body.familyName;
        if (!familyName.toLowerCase().includes('family')) {
            return next(new appError('family name must include the word "family" ', statusCode.BAD_REQUEST))
        } else if (familyName.toLowerCase() === 'family') {
            return next(new appError('name cannot be the word family alone!', statusCode.BAD_REQUEST))
        }
        validateRequest(familySchema)

        next()
    },
    joinFamilyMiddleware: validateRequest(joinFamilySchema),
    confirmMemberMiddleware: validateRequest(confirmMemberShema),
    cancelRequestMiddleware: validateRequest(cancelRequestSchema),
    createEvent: validateRequest(createFamilyEventSchema),
    updateEvent: validateRequest(updateFamilyEventSchema),
    deleteEvent: validateRequest(deleteEventSchema)
}

export default familyMiddleware