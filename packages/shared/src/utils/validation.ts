import { z } from 'zod';

/**
 * Validation utility functions for data integrity
 */

/**
 * Validates data against a Zod schema and returns typed result
 */
export function validateData<T>(schema: z.ZodSchema<T>, data: unknown): T {
  return schema.parse(data);
}

/**
 * Safely validates data and returns success/error result
 */
export function safeValidateData<T>(
  schema: z.ZodSchema<T>,
  data: unknown
): { success: true; data: T } | { success: false; error: z.ZodError } {
  const result = schema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return { success: false, error: result.error };
}

/**
 * Sanitizes user input to prevent injection attacks
 */
export function sanitizeInput(input: string): string {
  return input.trim().replace(/[<>]/g, '');
}

/**
 * Checks if a string is a valid Firebase document ID
 */
export function isValidDocumentId(id: string): boolean {
  // Firebase doc IDs can't be empty, contain '/', or be exactly '.' or '..'
  if (!id || id === '.' || id === '..' || id.includes('/')) {
    return false;
  }
  return true;
}
