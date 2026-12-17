import { HttpError } from '../utils/httpError.js';

export function validateObjectId(parameter) {
  return (req, _res, next) => {
    if (!/^[a-f\d]{24}$/i.test(req.params[parameter] || '')) return next(new HttpError(400, 'INVALID_ID', 'The supplied identifier is invalid'));
    return next();
  };
}
