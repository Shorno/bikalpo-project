import { z } from "zod";

/** A store picture must be one uploaded through our own Cloudinary upload. */
export const storePhotoInput = z.object({
  imageUrl: z
    .string()
    .url()
    .max(2048)
    .refine(
      (value) => value.startsWith("https://res.cloudinary.com/"),
      "Upload the picture first",
    ),
});
