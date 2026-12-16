import mongoose from "mongoose";
import Family_event from "../models/familyEvent.modal.js";
import appError from "../exceptions/appError.js";
import statusCode from "../constants/statusCode.js";
import Families from "../models/createFamily.model.js";
import { createIndividualNotification } from "./notification.services.js";

const familyEventServices = {
  createFamilyEvent: async ({ familyId, userId, eventData }) => {
    if (!familyId || !userId) {
      throw new appError(
        "Family and authenticated user information are required.",
        statusCode.BAD_REQUEST
      );
    }

    const {
      recordType,
      eventType,
      title,
      description,
      startsAt,
      endsAt,
      timezone,
      venue,
      celebrant,
      celebrantName,
      ageAtEvent,
      severity,
      status,
    } = eventData;

    // Validate required fields.
    if (
      !recordType ||
      !eventType ||
      !title?.trim() ||
      !description?.trim() ||
      !startsAt ||
      !timezone
    ) {
      throw new appError(
        "Please provide all required event information.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate record type.
    if (!["event", "incident"].includes(recordType)) {
      throw new appError(
        "Invalid record type.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate event date.
    const eventDate = new Date(startsAt);

    if (Number.isNaN(eventDate.getTime())) {
      throw new appError(
        "Please provide a valid event date and time.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate end date if provided.
    const eventEndDate = endsAt ? new Date(endsAt) : null;

    if (
      eventEndDate &&
      (Number.isNaN(eventEndDate.getTime()) ||
        eventEndDate < eventDate)
    ) {
      throw new appError(
        "Please provide a valid event end date.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate timezone.
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    } catch {
      throw new appError(
        "Please provide a valid timezone.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate incident-specific information.
    if (
      recordType === "incident" &&
      !["low", "medium", "high", "critical"].includes(severity)
    ) {
      throw new appError(
        "Please provide a valid incident severity.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate birthday-specific information.
    if (
      eventType === "birthday" &&
      !celebrantName?.trim()
    ) {
      throw new appError(
        "Please provide the celebrant's name.",
        statusCode.BAD_REQUEST
      );
    }

    // Automatically determine the category.
    const category = eventData.category || eventType;

    // Normalize values before checking for duplicates.
    const normalizedTitle = title.trim();
    const normalizedDescription = description.trim();
    const normalizedVenue = venue?.trim() || "";
    const normalizedCelebrantName =
      recordType === "event" ? celebrantName?.trim() || "" : "";

    const normalizedCelebrant =
      recordType === "event" ? celebrant || null : null;

    const normalizedAgeAtEvent =
      recordType === "event" &&
        ageAtEvent !== undefined &&
        ageAtEvent !== null &&
        ageAtEvent !== ""
        ? Number(ageAtEvent)
        : null;

    const normalizedSeverity =
      recordType === "incident" ? severity : null;

    // Check whether the exact event already exists in this family.
    const existingEvent = await Family_event.findOne({
      family: familyId,
      recordType,
      eventType,
      title: normalizedTitle,
      description: normalizedDescription,
      startsAt: eventDate,
      endsAt: eventEndDate,
      timezone,
      venue: normalizedVenue,
      celebrant: normalizedCelebrant,
      celebrantName: normalizedCelebrantName,
      ageAtEvent: normalizedAgeAtEvent,
      severity: normalizedSeverity,
    });

    if (existingEvent) {
      throw new appError(
        "This exact event already exists in your family records.",
        statusCode.CONFLICT
      );
    }

    // Create the event if no duplicate exists.
    const newEvent = await Family_event.create({
      family: familyId,
      createdBy: userId,

      recordType,
      eventType,
      category,

      title: normalizedTitle,
      description: normalizedDescription,

      startsAt: eventDate,
      endsAt: eventEndDate,

      timezone,
      venue: normalizedVenue,

      celebrant: normalizedCelebrant,
      celebrantName: normalizedCelebrantName,
      ageAtEvent: normalizedAgeAtEvent,

      reportedBy:
        recordType === "incident" ? userId : null,

      severity: normalizedSeverity,

      resolutionDetails: "",

      status: status || "scheduled",
    });

    return newEvent;
  },
  updateFamilyEvent: async ({ eventId, userId, eventData }) => {
    // Validate required information.
    if (!eventId || !userId || !eventData) {
      throw new appError(
        "Event ID, authenticated user information, and event data are required.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate MongoDB IDs.
    if (
      !mongoose.Types.ObjectId.isValid(eventId) ||
      !mongoose.Types.ObjectId.isValid(userId) ||
      !mongoose.Types.ObjectId.isValid(eventData.familyId)
    ) {
      throw new appError(
        "Invalid event, user, or family ID.",
        statusCode.BAD_REQUEST
      );
    }

    const {
      recordType,
      eventType,
      title,
      description,
      startsAt,
      timezone,
      venue,
      celebrantName,
      ageAtEvent,
      severity,
      status,
    } = eventData;

    // Validate required fields.
    if (
      !recordType ||
      !eventType ||
      !title?.trim() ||
      !description?.trim() ||
      !startsAt ||
      !timezone
    ) {
      throw new appError(
        "Please provide all required event information.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate record type using the existing model structure.
    if (!["event", "incident"].includes(recordType)) {
      throw new appError(
        "Invalid record type.",
        statusCode.BAD_REQUEST
      );
    }

    // Ensure incident records have the correct event type.
    if (
      (recordType === "incident" && eventType !== "incident") ||
      (recordType === "event" && eventType === "incident")
    ) {
      throw new appError(
        "The record type does not match the selected event type.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate event date.
    const eventDate = new Date(startsAt);

    if (Number.isNaN(eventDate.getTime())) {
      throw new appError(
        "Please provide a valid event date and time.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate timezone.
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    } catch {
      throw new appError(
        "Please provide a valid timezone.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate birthday-specific information.
    if (eventType === "birthday" && !celebrantName?.trim()) {
      throw new appError(
        "Please provide the celebrant's name.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate incident-specific information.
    if (
      recordType === "incident" &&
      !["low", "medium", "high", "critical"].includes(severity)
    ) {
      throw new appError(
        "Please provide a valid incident severity.",
        statusCode.BAD_REQUEST
      );
    }

    // Find the existing event.
    const existingEvent = await Family_event.findById(eventId);

    if (!existingEvent) {
      throw new appError(
        "The requested family event was not found.",
        statusCode.NOT_FOUND
      );
    }

    // Verify that the event belongs to the supplied family.
    const existingFamilyId = existingEvent.family.toString();

    if (existingFamilyId !== eventData.familyId.toString()) {
      throw new appError(
        "This event does not belong to the selected family.",
        statusCode.FORBIDDEN
      );
    }

    // Find the family and its leader.
    const family = await Families.findById(existingFamilyId)
      .select("leader.id");

    if (!family) {
      throw new appError(
        "The family associated with this event was not found.",
        statusCode.NOT_FOUND
      );
    }

    // Check event creator.
    const isCreator =
      existingEvent.createdBy?.toString() === userId.toString();

    // Check family leader.
    const isFamilyLeader =
      family.leader?.id?.toString() === userId.toString();

    // Only the creator or family leader can update the event.
    if (!isCreator && !isFamilyLeader) {
      throw new appError(
        "You are not authorized to update this event. Only the event creator or family leader can make changes.",
        statusCode.FORBIDDEN
      );
    }

    // Normalize event values.
    const normalizedTitle = title.trim();
    const normalizedDescription = description.trim();
    const normalizedVenue = venue?.trim() || "";

    // Generate category using the same approach as creation.
    const category = eventType;

    // Normalize birthday information.
    const normalizedCelebrantName =
      eventType === "birthday"
        ? celebrantName.trim()
        : "";

    const normalizedAgeAtEvent =
      eventType === "birthday" &&
        ageAtEvent !== undefined &&
        ageAtEvent !== null &&
        ageAtEvent !== ""
        ? Number(ageAtEvent)
        : null;

    // Normalize incident information.
    const normalizedSeverity =
      recordType === "incident" ? severity : null;

    // Check for duplicate events, excluding the current event.
    const duplicateEvent = await Family_event.findOne({
      _id: { $ne: eventId },
      family: existingFamilyId,
      recordType,
      eventType,
      title: normalizedTitle,
      description: normalizedDescription,
      startsAt: eventDate,
      timezone,
      venue: normalizedVenue,
      celebrantName: normalizedCelebrantName,
      ageAtEvent: normalizedAgeAtEvent,
      severity: normalizedSeverity,
    });

    if (duplicateEvent) {
      throw new appError(
        "This exact event already exists in your family records.",
        statusCode.CONFLICT
      );
    }

    // Prepare updated event information.
    const updateData = {
      recordType,
      eventType,
      category: category.toLowerCase(),
      title: normalizedTitle,
      description: normalizedDescription,
      startsAt: eventDate,
      timezone,
      venue: normalizedVenue,
      celebrantName: normalizedCelebrantName,
      ageAtEvent: normalizedAgeAtEvent,
      severity: normalizedSeverity,
      status: status || existingEvent.status,
      updatedBy: userId,
    };

    // Preserve an existing birthday celebrant reference.
    // The frontend currently submits only celebrantName.
    if (eventType === "birthday") {
      updateData.celebrant = existingEvent.celebrant || null;
    } else {
      updateData.celebrant = null;
    }

    // Preserve the existing end date because the current form
    // does not submit endsAt.
    updateData.endsAt = existingEvent.endsAt || null;

    // Preserve incident reporter when updating an incident.
    updateData.reportedBy =
      recordType === "incident"
        ? existingEvent.reportedBy || userId
        : null;

    // Remove incident-specific resolution details when changing
    // an incident into a normal event.
    if (recordType !== "incident") {
      updateData.resolutionDetails = "";
    }

    // Update the event.
    const updatedEvent = await Family_event.findByIdAndUpdate(
      eventId,
      {
        $set: updateData,
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    ).lean();

    if (!updatedEvent) {
      throw new appError(
        "Unable to update the family event.",
        statusCode.INTERNAL_SERVER_ERROR
      );
    }

    return updatedEvent;
  },

  fetchFamilyEvents: async ({ familyId, userId }) => {
    // Validate required information.
    if (!familyId || !userId) {
      throw new appError(
        "Family ID and authenticated user information are required.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate MongoDB ObjectId.
    if (!mongoose.Types.ObjectId.isValid(familyId)) {
      throw new appError(
        "Invalid family ID.",
        statusCode.BAD_REQUEST
      );
    }

    // Confirm that the family exists.
    const family = await Families.findById(familyId)
      .select("leader.id members.user members.status");

    if (!family) {
      throw new appError(
        "Family not found.",
        statusCode.NOT_FOUND
      );
    }

    // Check whether the authenticated user is the family leader.
    const isLeader =
      String(family.leader?.id) === String(userId);

    // Check whether the authenticated user is an approved member.
    const isApprovedMember = family.members?.some((member) => {
      return (
        String(member.user) === String(userId) &&
        member.status === "approved"
      );
    });

    if (!isLeader && !isApprovedMember) {
      throw new appError(
        "You are not authorized to access this family's events.",
        statusCode.FORBIDDEN
      );
    }

    // Fetch family events and populate reporter and creator details.
    const events = await Family_event.find({
      family: familyId
    })
      .populate({
        path: "reportedBy",
        select: "name"
      })
      .populate({
        path: "createdBy",
        select: "name"
      })
      .sort({
        startsAt: 1,
        createdAt: -1
      })
      .lean();

    // Add creatorName to every event.
    const eventsWithCreatorName = events.map((event) => ({
      ...event,
      creatorName: event.createdBy?.name || "Unknown"
    }));

    return eventsWithCreatorName;
  },
  // deleteFamilyEvent: async ({ eventId, familyId, userId }) => {
  //   if (!eventId || !familyId || !userId) {
  //     throw new appError(
  //       "Event ID, family ID, and authenticated user information are required.",
  //       statusCode.BAD_REQUEST
  //     );
  //   }

  //   if (
  //     !mongoose.Types.ObjectId.isValid(eventId) ||
  //     !mongoose.Types.ObjectId.isValid(familyId) ||
  //     !mongoose.Types.ObjectId.isValid(userId)
  //   ) {
  //     throw new appError(
  //       "Invalid event, family, or user ID.",
  //       statusCode.BAD_REQUEST
  //     );
  //   }

  //   const existingEvent = await Family_event.findById(eventId);

  //   if (!existingEvent) {
  //     throw new appError(
  //       "The requested family event was not found.",
  //       statusCode.NOT_FOUND
  //     );
  //   }

  //   const family = await Families.findById(familyId)
  //     .select("leader.id");

  //   if (!family) {
  //     throw new appError(
  //       "The requested family was not found.",
  //       statusCode.NOT_FOUND
  //     );
  //   }

  //   // Verify that the event belongs to the supplied family.
  //   const existingFamilyId = existingEvent.family?.toString();

  //   if (existingFamilyId !== familyId.toString()) {
  //     throw new appError(
  //       "This event does not belong to the selected family.",
  //       statusCode.FORBIDDEN
  //     );
  //   }

  //   // Check whether the authenticated user created the event.
  //   const isCreator = existingEvent.createdBy?.toString() === userId.toString();

  //   // Check whether the authenticated user is the family leader.
  //   const isFamilyLeader = family.leader?.id?.toString() === userId.toString();

  //   // Only the event creator or family leader can delete the event.
  //   if (!isCreator && !isFamilyLeader) {
  //     throw new appError(
  //       "You are not authorized to delete this event. Only the event creator or family leader can delete it.",
  //       statusCode.FORBIDDEN
  //     );
  //   }

  //   const deletedEvent = await Family_event.findOneAndDelete({
  //     _id: eventId,
  //     family: familyId,
  //   });

  //   if (!deletedEvent) {
  //     throw new appError(
  //       "The event could not be deleted. It may have already been removed.",
  //       statusCode.NOT_FOUND
  //     );
  //   }

  //   return deletedEvent;
  // },


  deleteFamilyEvent: async ({ eventId, familyId, userId }) => {
    if (!eventId || !familyId || !userId) {
      throw new appError(
        "Event ID, family ID, and authenticated user information are required.",
        statusCode.BAD_REQUEST
      );
    }

    if (
      !mongoose.Types.ObjectId.isValid(eventId) ||
      !mongoose.Types.ObjectId.isValid(familyId) ||
      !mongoose.Types.ObjectId.isValid(userId)
    ) {
      throw new appError(
        "Invalid event, family, or user ID.",
        statusCode.BAD_REQUEST
      );
    }

    const existingEvent = await Family_event.findById(eventId);

    if (!existingEvent) {
      throw new appError(
        "The requested family event was not found.",
        statusCode.NOT_FOUND
      );
    }

    const family = await Families.findById(familyId)
      .select("leader.id");

    if (!family) {
      throw new appError(
        "The requested family was not found.",
        statusCode.NOT_FOUND
      );
    }

    // Verify that the event belongs to the supplied family.
    const existingFamilyId = existingEvent.family?.toString();

    if (existingFamilyId !== familyId.toString()) {
      throw new appError(
        "This event does not belong to the selected family.",
        statusCode.FORBIDDEN
      );
    }

    // Identify the event creator.
    const creatorId = existingEvent.createdBy?.toString();

    const isCreator = creatorId === userId.toString();

    // Identify the family leader.
    const leaderId = family.leader?.id?.toString();

    const isFamilyLeader = leaderId === userId.toString();

    // Only the creator or family leader can delete the event.
    if (!isCreator && !isFamilyLeader) {
      throw new appError(
        "You are not authorized to delete this event. Only the event creator or family leader can delete it.",
        statusCode.FORBIDDEN
      );
    }

    // Save event information before deletion.
    const eventTitle =
      existingEvent.title ||
      (existingEvent.celebrantName
        ? `${existingEvent.celebrantName}'s Birthday`
        : "Untitled Event");

    // Identify the person performing the deletion.
    const deletedByLeader = isFamilyLeader && !isCreator;
    const deletedByCreator = isCreator;

    // Delete only after authorization.
    const deletedEvent = await Family_event.findOneAndDelete({
      _id: eventId,
      family: familyId,
    });

    if (!deletedEvent) {
      throw new appError(
        "The event could not be deleted. It may have already been removed.",
        statusCode.NOT_FOUND
      );
    }

    // Send the appropriate individual notification after successful deletion.
    try {
      if (deletedByLeader && creatorId !== userId.toString()) {
        await createIndividualNotification({
          userId: creatorId,
          senderId: userId,
          title: "Your Event Was Removed",
          text: `The family leader has removed your event, "${eventTitle}". Please contact the family leader to understand why it was removed before creating the event again.`,
          type: "GENERAL",
          relatedId: null,
        });
      }

      if (deletedByCreator && leaderId !== userId.toString()) {
        await createIndividualNotification({
          userId: leaderId,
          senderId: userId,
          title: "Event Deleted by Creator",
          text: `"${eventTitle}" was deleted by its creator.`,
          type: "GENERAL",
          relatedId: null,
        });
      }
    } catch (notificationError) {
      // Notification failure must not affect successful event deletion.
      console.error(
        "Failed to send event deletion notification:",
        notificationError
      );
    }

    return deletedEvent;
  },


};

export default familyEventServices;
