

export const sanitizeInput = (allowedFields) => {
  return (req, res, next) => {
    const cleanData = {};

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        const value = req.body[field];

        if (typeof value === "string") {
          cleanData[field] = value
            .replace(/<[^>]*>/g, "")
            .replace(/\$/g, "")
            .trim();
        } else {
          cleanData[field] = value;
        }
      }
    }

    const invalidFields = Object.keys(req.body).filter(
      field => !allowedFields.includes(field)
    );

    if (invalidFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid fields provided",
        fields: invalidFields
      });
    }

    req.body = cleanData;
    next();
  };
};
