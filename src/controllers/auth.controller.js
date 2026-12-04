import crypto from "crypto";
import jwt from "jsonwebtoken";
import CONFIG from "../config/config.js";
import {
    AUTH_COOKIE_NAME, AUTH_COOKIE_OPTIONS, REFRESH_COOKIE_NAME,
    REFRESH_COOKIE_OPTIONS, clearAuthCookie, clearRefreshCookie
} from "../config/cookieOptions.js";
import statusCode from "../constants/statusCode.js";
import appError from "../exceptions/appError.js";
import successResponse from "../exceptions/successResponse.js";
import { generateCsrfToken } from "../middlewares/security/csrfProtection.js";
import RefreshSession from "../models/refreshSession.model.js";
import { createUser, findUserByEmail, findUserById, updateUser } from "../services/user.services.js";
import { uploadAndSaveImage } from "../utils/imageUtils/ImageUpload.cloudinary.js";
import encryptPassword from "../utils/passwordUtils/encryptPassword.js";
import verifyPassword from "../utils/passwordUtils/verifyPassword.js";
import { sendNotificationEmail } from "../services/email.services.js";

import { randomInt } from "node:crypto";


const ACCESS_TOKEN_LIFETIME = "1h";
const REFRESH_TOKEN_LIFETIME = "30d";
const REFRESH_SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const createAccessToken = (user) => {
    const payload = {
        id: user.id, email: user.email, username: user.name,
        role: user.role, imageURL: user.image?.imageUrl ?? ""
    };
    const token = jwt.sign(payload, CONFIG.ENV.JWT_ACCESS_TOKEN_SECRET, {
        algorithm: "HS256", expiresIn: ACCESS_TOKEN_LIFETIME
    });
    return { token, payload, expiresAt: Date.now() + 60 * 60 * 1000 };
};

const createRefreshToken = (userId, sessionId) => jwt.sign(
    { id: userId, sid: sessionId, type: "refresh" },
    CONFIG.ENV.JWT_REFRESH_TOKEN_SECRET,
    { algorithm: "HS256", expiresIn: REFRESH_TOKEN_LIFETIME }
);

const setAuthenticationCookies = (res, accessToken, refreshToken) => {
    res.cookie(AUTH_COOKIE_NAME, accessToken, AUTH_COOKIE_OPTIONS);
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, REFRESH_COOKIE_OPTIONS);
};

const clearSessionCookiesAndResetCsrf = (req, res) => {
    clearAuthCookie(res);
    clearRefreshCookie(res);
    req.cookies = req.cookies || {};
    delete req.cookies[AUTH_COOKIE_NAME];
    generateCsrfToken(req, res, { overwrite: true });
};

const authController = {

    csrfToken: (req, res, next) => {
        try {
            const csrfToken = generateCsrfToken(req, res);

            return successResponse(
                res,
                { csrfToken },
                "CSRF token generated successfully"
            );
        } catch (error) {
            return next(error);
        }
    },


    register: async (req, res, next) => {
        console.log("Registration route hit");

        try {
            // Multer has already processed the uploaded image.
            const uploadedFile = req.file || null;

            const { name, email, phoneNumber, dob, password, terms } = req.body;

            // Validate terms
            if (terms !== "true") {
                return next(
                    new appError(
                        "Please agree to the terms and conditions.",
                        statusCode.BAD_REQUEST
                    )
                );
            }

            // Validate required duplicatedFields
            if (!name || !email || !phoneNumber || !password) {
                return next(
                    new appError(
                        "Supply the complete details.",
                        statusCode.BAD_REQUEST
                    )
                );
            }

            let profilePictureData = null;

            // Upload image to Cloudinary if provided
            if (uploadedFile) {
                const cloudinaryResult = await uploadAndSaveImage(
                    uploadedFile.buffer
                );

                profilePictureData = {
                    imageUrl: cloudinaryResult.image_url,
                    cloudinary_id: cloudinaryResult.cloudinary_id
                };
            }

            // Hash password
            const hashedPassword = await encryptPassword(password);

            // Prepare user data
            const userData = {
                name,
                email,
                phoneNumber,
                dob,
                password: hashedPassword,
                terms: true,
                image: profilePictureData
            };

            // Create user
            const newUser = await createUser(userData);

            if (!newUser) {
                return next(
                    new appError(
                        "An error occurred, please try again.",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            console.log("New user created successfully");

            return successResponse(
                res,
                newUser,
                "Registration successful",
                statusCode.CREATED
            );

        } catch (error) {
            console.error("Registration error:", error);

            // Handle duplicate email or other unique duplicatedFields
            if (error.code === 11000) {
                const duplicatedField = Object.keys(error.keyValue)[0];

                return next(
                    new appError(
                        `This ${duplicatedField} is already registered.`,
                        statusCode.BAD_REQUEST
                    )
                );
            }

            // Handle database connection errors
            if (
                error.name === "MongooseServerSelectionError" ||
                error.message?.includes("topology") ||
                error.message?.includes("ECONNREFUSED")
            ) {
                return next(
                    new appError(
                        "Database service is temporarily unavailable. Please try again later.",
                        statusCode.SERVICE_UNAVAILABLE
                    )
                );
            }

            return next(
                new appError(
                    error.message || "Registration failed.",
                    statusCode.INTERNAL_SERVER_ERROR
                )
            );
        }
    },


    login: async (req, res, next) => {

        const { email, password } = req.body;


        if (!email) {
            return next(new appError('Provide email address', statusCode.BAD_REQUEST))
        }

        try {

            // Find user.
            const user = await findUserByEmail(email);


            // Use a generic response to prevent account enumeration.
            if (!user) {
                return next(new appError("Invalid email or password", statusCode.UNAUTHORISED));
            }

            // Verify password.
            const isPasswordCorrect = await verifyPassword(
                password,
                user.password
            );

            if (!isPasswordCorrect) {
                return next(new appError("Invalid email or password", statusCode.UNAUTHORISED));
            }

            // Create a short-lived access token and a persistent refresh session.
            const { token, payload, expiresAt } = createAccessToken(user);
            const session = await RefreshSession.create({
                userId: user._id,
                tokenHash: crypto.randomBytes(32).toString("hex"),
                expiresAt: new Date(Date.now() + REFRESH_SESSION_LIFETIME_MS)
            });

            const refreshToken = createRefreshToken(user.id, session.id);
            session.tokenHash = hashToken(refreshToken);
            await session.save();

            setAuthenticationCookies(res, token, refreshToken);

            req.cookies = req.cookies || {};
            req.cookies[AUTH_COOKIE_NAME] = token;
            const csrfToken = generateCsrfToken(req, res, { overwrite: true });

            return successResponse(
                res,
                { ...payload, accessTokenExpiresAt: expiresAt },
                "Login successful",
                200,
                csrfToken
            );

        } catch (error) {

            return next(error);
        }
    },


    refresh: async (req, res, next) => {
        try {
            const oldRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
            if (!oldRefreshToken) {
                return next(new appError("Refresh session expired. Please log in again.", statusCode.UNAUTHORISED));
            }

            let decoded;
            try {
                decoded = jwt.verify(oldRefreshToken, CONFIG.ENV.JWT_REFRESH_TOKEN_SECRET, { algorithms: ["HS256"] });
            } catch {
                clearSessionCookiesAndResetCsrf(req, res);
                return next(new appError("Refresh session expired. Please log in again.", statusCode.UNAUTHORISED));
            }

            if (decoded.type !== "refresh" || !decoded.id || !decoded.sid) {
                return next(new appError("Invalid refresh session. Please log in again.", statusCode.UNAUTHORISED));
            }

            const session = await RefreshSession.findOne({
                _id: decoded.sid,
                userId: decoded.id,
                tokenHash: hashToken(oldRefreshToken),
                revokedAt: null,
                expiresAt: { $gt: new Date() }
            });

            if (!session) {
                clearSessionCookiesAndResetCsrf(req, res);
                return next(new appError("Refresh session is no longer valid. Please log in again.", statusCode.UNAUTHORISED));
            }

            const user = await findUserById(decoded.id);
            if (!user) {
                await RefreshSession.updateOne({ _id: session._id }, { $set: { revokedAt: new Date() } });
                clearSessionCookiesAndResetCsrf(req, res);
                return next(new appError("The account associated with this session no longer exists.", statusCode.UNAUTHORISED));
            }

            const { token, payload, expiresAt } = createAccessToken(user);
            const newRefreshToken = createRefreshToken(user.id, session.id);

            const rotated = await RefreshSession.findOneAndUpdate(
                {
                    _id: session._id,
                    tokenHash: hashToken(oldRefreshToken),
                    revokedAt: null,
                    expiresAt: { $gt: new Date() }
                },
                {
                    $set: {
                        tokenHash: hashToken(newRefreshToken),
                        expiresAt: new Date(Date.now() + REFRESH_SESSION_LIFETIME_MS)
                    }
                },
                { new: true }
            );

            if (!rotated) {
                clearSessionCookiesAndResetCsrf(req, res);
                return next(new appError("Refresh session has already been used. Please log in again.", statusCode.UNAUTHORISED));
            }

            setAuthenticationCookies(res, token, newRefreshToken);
            req.cookies = req.cookies || {};
            req.cookies[AUTH_COOKIE_NAME] = token;
            const csrfToken = generateCsrfToken(req, res, { overwrite: true });

            return successResponse(
                res,
                { ...payload, accessTokenExpiresAt: expiresAt },
                "Session refreshed successfully",
                statusCode.SUCCESS,
                csrfToken
            );
        } catch (error) {
            return next(error);
        }
    },

    // resetPasswordSendToken: async (req, res, next) => {
    //     console.log('reset password send token route hitted');
    //     const { email } = req.body

    //     if (!email) {
    //         return next(new appError('email required', statusCode.BAD_REQUEST))
    //     }

    //     try {
    //         const user = await findUserByEmail(email)
    //         if (!user) {
    //             return next(new appError("user not registered!", statusCode.NOT_FOUND))

    //         }



    //     } catch (error) {
    //         return next(error)
    //     }


    // },

    // LOGOUT CONTROLLER

    resetPasswordSendToken: async (req, res, next) => {
        console.log("reset password send token route hit");

        const { email } = req.body;

        if (!email) {
            return next(
                new appError("Email required", statusCode.BAD_REQUEST)
            );
        }

        try {
            const user = await findUserByEmail(email);

            if (!user) {
                return next(
                    new appError(
                        "User not registered!",
                        statusCode.NOT_FOUND
                    )
                );
            }

            const resetToken = String(
                randomInt(0, 1000000)
            ).padStart(6, "0");

            // Set token expiration to one hour from now
            const resetTokenExpiresAt = new Date(
                Date.now() + 60 * 60 * 1000
            );

            const updatedUser = await updateUser({
                id: user._id,
                resetPasswordToken: resetToken,
                resetPasswordTokenExpiresAt: resetTokenExpiresAt,
            });

            if (!updatedUser) {
                return next(
                    new appError(
                        "Unable to generate password reset token.",
                        statusCode.INTERNAL_SERVER_ERROR
                    )
                );
            }

            // try {
            //     await sendNotificationEmail({
            //         to: user.email,
            //         username: user.name,
            //         title: "Password Reset Request",
            //         subject: "Family Diary - Password Reset Code",
            //         message: `You requested to reset your Family Diary password.

            //         Your password reset code is:

            //         ${resetToken}

            //         This code expires in 1 hour. If you did not request this password reset, you can safely ignore this email.`,
            //         actionText: "Reset Password",
            //         actionUrl: `${process.env.CLIENT_URL}/reset-password`,
            //     });

            // } catch (emailError) {
            //     console.error(
            //         "Password reset email delivery failed:",
            //         emailError
            //     );

            //     // Invalidate the token because the email failed
            //     await updateUser({
            //         id: user._id,
            //         resetPasswordToken: "expired",
            //         resetPasswordTokenExpiresAt: null,
            //     });

            //     return next(
            //         new appError(
            //             "Unable to send the password reset email. Please try again later.",
            //             statusCode.INTERNAL_SERVER_ERROR
            //         )
            //     );
            // }

            // Automatically expire the token after one hour
            const expirationTimer = setTimeout(async () => {
                try {
                    // Find the latest user document
                    const latestUser = await findUserByEmail(user.email);

                    // Only expire the token if it is still the same token
                    if (
                        latestUser &&
                        latestUser.resetPasswordToken === resetToken
                    ) {
                        await updateUser({
                            id: user._id,
                            resetPasswordToken: "expired",
                            resetPasswordTokenExpiresAt: 'expired',
                        });

                        console.log(
                            `Password reset token expired for ${user.email}`
                        );
                    }
                } catch (timerError) {
                    console.error(
                        "Password reset token expiration failed:",
                        timerError
                    );
                }
            }, 60 * 60 * 1000);

            // Allow Node.js to exit naturally when appropriate
            expirationTimer.unref?.();

            return successResponse(
                res,
                "token sent",
                "Password reset code sent successfully."
            );

        } catch (error) {
            return next(error);
        }
    },
    resetPasswordTokenConfirm: async (req, res, next) => {
        console.log("reset password token confirm route hitted");

        const { email, token } = req.body;

        if (!token) {
            return next(
                new appError(
                    "token missing",
                    statusCode.BAD_REQUEST
                )
            );
        }

        if (!email) {
            return next(
                new appError(
                    "email missing in the request",
                    statusCode.BAD_REQUEST
                )
            );
        }

        try {
            const user = await findUserByEmail(email);

            if (!user) {
                return next(
                    new appError(
                        "user not registered",
                        statusCode.NOT_FOUND
                    )
                );
            }

            console.log("user detail is: ", user.resetPasswordToken);

            if (token !== user.resetPasswordToken) {
                return next(
                    new appError(
                        "Incorrect token",
                        statusCode.UNAUTHORISED
                    )
                );
            }

            const expiredAt = user.resetPasswordTokenExpiresAt;

            if (
                !expiredAt ||
                new Date(expiredAt).getTime() <= Date.now() || expiredAt === 'expired'
            ) {
                user.resetPasswordToken = "expired";
                user.resetPasswordTokenExpiresAt = null;

                await user.save();

                return next(
                    new appError(
                        "Reset password token has expired. Please request a new token.",
                        statusCode.UNAUTHORISED
                    )
                );
            }

            try {
                const requestedReset = await updateUser({
                    id: user._id,
                    requestedPasswordReset: true
                })

                if (!requestedReset) {
                    return next(new appError('setting password request status failed', statusCode.INTERNAL_SERVER_ERROR))
                }

                return successResponse(res, {requestResetStatus:true}, 'password reset request successful, create a new password')
            } catch (error) {
                return next(error);
            }

        } catch (error) {
            return next(error);
        }
    },

    createNewPassword: async (req, res, next)=>{
        console.log('create new password route hitted');
        const {password, email} = req. body
        
        if (!password) {
            return next(new appError('password missing', statusCode.BAD_REQUEST))
        }
        
        if (!email) {
            return next(new appError('email missing in the request', statusCode.BAD_REQUEST))
        }
        

        try {
            const user = await findUserByEmail(email)
            
            if (!user) {
                return next(new appError('user not registered', statusCode.NOT_FOUND))
            }

            if (!user.requestedPasswordReset) {
                return next(new appError('please request for password reset before creating a new password', statusCode.UNAUTHORISED))
            }

            const hashedPassword = await encryptPassword(password);
            
            try {
                const newPassword = await updateUser({
                    id: user._id,
                    password: hashedPassword,
                    requestedPasswordReset:false,
                    resetPasswordTokenExpiresAt:null,
                    resetPasswordToken: null
                })

                if (!newPassword) {
                    return next(new appError("failed to create password, please try again!", statusCode.INTERNAL_SERVER_ERROR))
                }

                return successResponse(res, 'created', "new password created successfully")
            } catch (error) {
                return next(error)
            }
            
            
        } catch (error) {
            return next(error)
        }
        
    },

    logout: async (req, res, next) => {

        try {
            const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
            if (refreshToken) {
                try {
                    const decoded = jwt.verify(refreshToken, CONFIG.ENV.JWT_REFRESH_TOKEN_SECRET, { algorithms: ["HS256"] });
                    await RefreshSession.updateOne(
                        { _id: decoded.sid, tokenHash: hashToken(refreshToken), revokedAt: null },
                        { $set: { revokedAt: new Date() } }
                    );
                } catch {
                    // Always clear cookies, even if the refresh token is invalid.
                }
            }

            clearAuthCookie(res);
            clearRefreshCookie(res);

            // Switch the CSRF token back to the anonymous session context.
            req.cookies = req.cookies || {};
            delete req.cookies[AUTH_COOKIE_NAME];
            const csrfToken = generateCsrfToken(req, res, { overwrite: true });

            return res.status(statusCode.SUCCESS).json({
                success: true,
                message: "Logout successful",
                csrfToken
            });
        } catch (error) {
            return next(error);
        }
    }



}

export default authController