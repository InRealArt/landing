import React from "react";
import { toSlug } from "./slug";

// Regex pour valider l'email
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/

/**
 * Valide une adresse email avec une expression régulière
 * @param email L'adresse email à valider
 * @returns true si l'email est valide, false sinon
 */
export const validateEmail = (email: string): boolean => {
  return EMAIL_REGEX.test(email)
}

/**
 * Converts a string to a URL-friendly slug
 * @param str The string to convert to a slug
 * @returns The slugified string
 */
export const stringToSlug = (str: string): string => toSlug(str);

/**
 * Formats text with line breaks for JSX rendering
 * @param text The text containing line breaks (LF) to format
 * @returns JSX elements with proper line breaks
 */
export const formatTextWithLineBreaksJSX = (text: string | null | undefined) => {
  if (!text) return null
  return text.split('\n').map((line, index, array) => (
    <span key={index}>
      {line}
      {index < array.length - 1 && <br />}
    </span>
  ))
};
