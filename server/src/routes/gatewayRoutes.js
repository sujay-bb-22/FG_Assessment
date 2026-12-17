import { Router } from 'express';
import { gatewayController } from '../controllers/gatewayController.js';

export const gatewayRoutes = Router({ mergeParams: true });
gatewayRoutes.use((req, res, next) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.endpointId || '')) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'The endpoint identifier is invalid', requestId: req.id } });
  return next();
});
gatewayRoutes.all('/', gatewayController);
gatewayRoutes.all('/*path', gatewayController);
