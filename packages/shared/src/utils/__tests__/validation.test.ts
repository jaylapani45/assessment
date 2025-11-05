import { z } from 'zod';
import {
  validateData,
  safeValidateData,
  sanitizeInput,
  isValidDocumentId,
} from '../validation';

describe('Validation Utilities', () => {
  describe('validateData', () => {
    const TestSchema = z.object({
      name: z.string(),
      age: z.number(),
    });

    it('should validate correct data', () => {
      const data = { name: 'John', age: 30 };
      const result = validateData(TestSchema, data);
      expect(result).toEqual(data);
    });

    it('should throw error for invalid data', () => {
      const data = { name: 'John', age: 'thirty' };
      expect(() => validateData(TestSchema, data)).toThrow();
    });
  });

  describe('safeValidateData', () => {
    const TestSchema = z.object({
      email: z.string().email(),
    });

    it('should return success for valid data', () => {
      const result = safeValidateData(TestSchema, { email: 'test@example.com' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.email).toBe('test@example.com');
      }
    });

    it('should return error for invalid data', () => {
      const result = safeValidateData(TestSchema, { email: 'invalid-email' });
      expect(result.success).toBe(false);
    });
  });

  describe('sanitizeInput', () => {
    it('should remove angle brackets', () => {
      expect(sanitizeInput('<script>alert("xss")</script>')).toBe('scriptalert("xss")/script');
    });

    it('should trim whitespace', () => {
      expect(sanitizeInput('  hello  ')).toBe('hello');
    });

    it('should handle normal text', () => {
      expect(sanitizeInput('Hello world')).toBe('Hello world');
    });
  });

  describe('isValidDocumentId', () => {
    it('should accept valid IDs', () => {
      expect(isValidDocumentId('valid-id-123')).toBe(true);
      expect(isValidDocumentId('abc')).toBe(true);
    });

    it('should reject invalid IDs', () => {
      expect(isValidDocumentId('')).toBe(false);
      expect(isValidDocumentId('.')).toBe(false);
      expect(isValidDocumentId('..')).toBe(false);
      expect(isValidDocumentId('path/with/slash')).toBe(false);
    });
  });
});
