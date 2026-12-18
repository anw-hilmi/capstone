function validate(schema, location = 'body') {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[location], {
      abortEarly: false,
      stripUnknown: location === 'body',
    })

    if (error) {
      return res.status(400).json({
        message: 'Validation failed',
        errors: error.details.map((detail) => ({
          field: detail.path.join('.'),
          message: detail.message,
        })),
      })
    }

    Object.defineProperty(req, location, {
      configurable: true,
      enumerable: true,
      writable: true,
      value,
    })
    return next()
  }
}

export default validate
