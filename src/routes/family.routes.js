import { Router } from "express";

// local import 
import familyController from "../controllers/family.controller.js";
import authenticateJWT from "../middlewares/authenticate_jwt.middleware.js";
import familyMiddleware from "../middlewares/family.middleware.js";
import authorizeRoles from "../middlewares/security/authorizeRoles.js";

const router = Router();

// family routes
router.use(authenticateJWT)
router.post('/create-family',familyMiddleware.createFamilyMiddleware, familyController.createFamily);
router.get('/fetch-family', familyController.fetchFamilies)
router.post('/join-family', familyMiddleware.joinFamilyMiddleware, familyController.joinFamily);
router.post('/leader/confirm-member',familyMiddleware.confirmMemberMiddleware, authorizeRoles('leader', 'admin'), familyController.confirmNewMember)
router.delete("/leader/reject-member", authorizeRoles('leader', 'admin'), familyController.rejectNewMember )
router.get("/my-membership",  familyController.getMyFamilyMembership);
router.delete("/cancel-request", familyMiddleware.cancelRequestMiddleware, familyController.cancelRequest);
router.post("/create-event", familyMiddleware.createEvent, familyController.createEvent);
router.patch("/update-event/:eventId", familyMiddleware.updateEvent, familyController.updateEvent)
router.patch("/switch-family", familyMiddleware.joinFamilyMiddleware, familyController.switchFamily);
router.get("/fetch-events", familyController.fetchEvents);
router.get("/closest-birthday", familyController.fetchFamilyBirthdays);
router.delete('/delete-event', familyController.deleteFamilyEvent)


export default router