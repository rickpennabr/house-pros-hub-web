/**
 * Rate limit configurations for different endpoint types
 */

export interface RateLimitConfig {
  windowMs: number; // Time window in milliseconds
  maxRequests: number; // Maximum requests per window
  message: string; // Error message when limit exceeded
}

export const RATE_LIMIT_CONFIGS = {
  // Authentication endpoints - strict limits to prevent brute force
  auth: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 5,
    message: 'Too many authentication attempts. Please try again later.',
  } as RateLimitConfig,

  // File upload endpoints - prevent abuse
  upload: {
    windowMs: 60 * 60 * 1000, // 1 hour
    maxRequests: 10,
    message: 'Upload limit exceeded. Please try again later.',
  } as RateLimitConfig,

  // Estimate image uploads (ProBot + estimate page) - separate quota so multiple images per estimate are allowed
  estimateUpload: {
    windowMs: 60 * 60 * 1000, // 1 hour
    maxRequests: 30,
    message: 'Upload limit exceeded. Please try again later.',
  } as RateLimitConfig,

  // Business gallery images (up to 30 per business). Room to fill the gallery and replace a few in the same hour.
  businessGalleryUpload: {
    windowMs: 60 * 60 * 1000, // 1 hour
    maxRequests: 60,
    message: 'Upload limit exceeded. Please try again later.',
  } as RateLimitConfig,

  // General API endpoints - more lenient
  general: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 100,
    message: 'Rate limit exceeded. Please slow down your requests.',
  } as RateLimitConfig,

  // Business creation/editing - moderate limits
  business: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 20,
    message: 'Too many business operations. Please try again later.',
  } as RateLimitConfig,

  // ProBot chat - prevent spam (POST send message)
  chat: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 30,
    message: 'Too many messages. Please slow down.',
  } as RateLimitConfig,

  // Chat read (GET messages) - separate from send so polling does not block sending
  chatRead: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 90,
    message: 'Too many requests. Please slow down.',
  } as RateLimitConfig,

  // Chat presence (GET businessIds/for=hub/visitorId + POST heartbeat) - allow polling + heartbeats without 429
  presence: {
    windowMs: 2 * 60 * 1000, // 2 minutes
    maxRequests: 60,
    message: 'Too many presence updates. Please slow down.',
  } as RateLimitConfig,

  // Guest and signed-in ProEstimate bookings
  booking: {
    windowMs: 60 * 60 * 1000, // 1 hour
    maxRequests: 8,
    message: 'Too many booking attempts. Please try again later.',
  } as RateLimitConfig,

  // AI photo descriptions (Quick FIX). Guests too, so keyed by user or IP. Free Gemini quota is small.
  aiDescribe: {
    windowMs: 60 * 60 * 1000,
    maxRequests: 20,
    message: 'Too many AI descriptions. Please type it in for now.',
  } as RateLimitConfig,

  // Public invoice/estimate links (token in the URL). Keyed by IP.
  publicLinkRead: {
    windowMs: 60 * 60 * 1000,
    maxRequests: 120,
    message: 'Too many requests. Please try again later.',
  } as RateLimitConfig,

  // Pay or approve from a public link (creates Stripe sessions, signs estimates).
  publicLinkWrite: {
    windowMs: 60 * 60 * 1000,
    maxRequests: 20,
    message: 'Too many attempts. Please try again later.',
  } as RateLimitConfig,

  appointmentManage: {
    windowMs: 60 * 60 * 1000,
    maxRequests: 60,
    message: 'Too many appointment updates. Please try again later.',
  } as RateLimitConfig,

  // Live agent apps searching or reading. Keyed by app id.
  agent: {
    windowMs: 60 * 1000,
    maxRequests: 60,
    message: 'Agent rate limit exceeded. Please slow down.',
  } as RateLimitConfig,

  // Failed agent keys, keyed by IP.
  agentAuth: {
    windowMs: 60 * 1000,
    maxRequests: 30,
    message: 'Too many failed agent authentication attempts. Please try again later.',
  } as RateLimitConfig,

  // Estimate requests opened by an agent app. Keyed by app id.
  agentWrite: {
    windowMs: 60 * 60 * 1000,
    maxRequests: 20,
    message: 'Agent estimate limit exceeded. Please try again later.',
  } as RateLimitConfig,

  // Exact-email copy of a hub customer's own profile into the caller's CRM.
  hubCustomerLookup: {
    windowMs: 60 * 60 * 1000,
    maxRequests: 15,
    message: 'Too many account lookups. Wait a while and try again.',
  } as RateLimitConfig,

  // Push subscription (admin, contractor, visitor) - prevent subscription spam
  pushSubscription: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 10,
    message: 'Too many push subscription updates. Please try again later.',
  } as RateLimitConfig,
} as const;

export type RateLimitType = keyof typeof RATE_LIMIT_CONFIGS;

