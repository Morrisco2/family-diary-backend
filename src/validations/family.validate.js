import { z } from 'zod';

export const familySchema = z.object({
    familyName: z.string({ required_error: 'name is required' })
        .nonempty({ message: 'family name is required' })
        .regex(/^[A-Za-z\s]+$/, { message: 'name must contain letters only' })
        .max(40, { message: 'family name cannot be more than 40 characters' })
})

export const joinFamilySchema = z.object({
    familyId: z
        .string()
        .regex(
            /^[0-9a-fA-F]{24}$/,
            "Invalid family ID"
        ),
});

export const confirmMemberShema = z.object({
    senderId: z
        .string()
        .regex(
            /^[0-9a-fA-F]{24}$/,
            "Invalid family ID"
        ),
    notificationId: z
        .string()
        .regex(
            /^[0-9a-fA-F]{24}$/,
            "Invalid family ID"
        ),
})

export const cancelRequestSchema = z.object({
    familyId: z
        .string()
        .regex(
            /^[0-9a-fA-F]{24}$/,
            "Invalid family ID"
        ),
    familyName: z
        .string({ required_error: 'name is required' })
        .nonempty({ message: 'family name is required' })
        .regex(/^[A-Za-z\s]+$/, { message: 'name must contain letters only' })
        .max(40, { message: 'family name cannot be more than 40 characters' })
})