import { z } from "zod";

export const categoryNameSchema = z.string().trim().min(1, "Enter a category").max(50);

/** Offered as suggestions. Any other name can be typed in. */
export const suggestedCategories = [
  "Real estate",
  "Car",
  "Food",
  "Utilities",
  "Insurance",
  "Phone and internet",
  "Entertainment",
  "Health",
];
