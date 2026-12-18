import dns from 'node:dns';
// payOS payouts accept only allowlisted IPv4 addresses; this host also has a rotating IPv6 address,
// which Node would otherwise prefer for outbound calls (payOS then answers 403, IP not allowed).
dns.setDefaultResultOrder('ipv4first');
import PayOSPayoutService from './src/core/server/services/PayOSPayoutService';
import RefundToSourceService from './src/core/server/services/RefundToSourceService';
import CommerceEmailService from './src/core/server/services/CommerceEmailService';
import SaleCampaignService from './src/core/server/services/SaleCampaignService';
import e, { NextFunction, Request, Response } from 'express';
import next from 'next';
import apiRouter, { initializeApiRoutes } from './apiRouter';
import Logger from './src/shared/server/utils/logger';
import bodyParser from 'body-parser';
import cookieParser from 'cookie-parser';
import DatabaseProvider from './src/core/server/database/Database.Provider';
import { AuthenticationMiddleware } from './src/core/server/middleware/Authentication.Middleware';
import { LoginRateLimitMiddleware } from './src/core/server/middleware/LoginRateLimit.Middleware';
import { AuthRequestRateLimitMiddleware } from './src/core/server/middleware/AuthRequestRateLimit.Middleware';
import { VoucherRateLimitMiddleware } from './src/core/server/middleware/VoucherRateLimit.Middleware';
import { AgentServiceAuthMiddleware } from './src/core/server/middleware/AgentServiceAuth.Middleware';
import { SecurityHeadersMiddleware } from './src/core/server/middleware/SecurityHeaders.Middleware';
import { CanonicalHostMiddleware } from './src/core/server/middleware/CanonicalHost.Middleware';
import FileStorageService, { PUBLIC_UPLOAD_PREFIX } from './src/core/server/services/FileStorageService';
import ApiResponse from './src/shared/server/utils/ApiResponseUtils';
import ReservationReminderService from './src/core/server/services/ReservationReminderService';
import PawnReminderService from './src/core/server/services/PawnReminderService';
import CustomerNotificationService from './src/core/server/services/CustomerNotificationService';
import { assertMarketingConfig } from './src/core/server/services/marketing/platforms';
import { assertSessionConfiguration } from './src/shared/server/utils/StartupValidation';
import { assertSuperAiConfig } from './src/core/server/services/delivery/SuperAiClient';
import VoucherService from './src/core/server/services/VoucherService';
import PromotionService from './src/core/server/services/PromotionService';
import NotificationDispatchService from './src/core/server/services/NotificationDispatchService';
import OrderSyncService from './src/core/server/services/OrderSyncService';
import LoyaltyService from './src/core/server/services/LoyaltyService';
import PromotionReconciliationService from './src/core/server/services/PromotionReconciliationService';
import CatalogHealthService from './src/core/server/services/CatalogHealthService';

if (!process.env.NEXT_MANUAL_SIG_HANDLE) {
  process.on('SIGTERM', () => process.exit(0));
  process.on('SIGINT', () => process.exit(0));
}

const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev, turbopack: dev && process.env.TURBOPACK === '1' });
const handle = app.getRequestHandler();

Logger.INFO('Starting server...');

app
  .prepare()
  .then(async () => {
    // Next loads .env during preparation; validate the effective runtime configuration before accepting traffic.
    assertMarketingConfig();
    assertSuperAiConfig();
    assertSessionConfiguration(process.env);
    await initializeApiRoutes();
    // initialize the manager database connection
    return DatabaseProvider.initialize();
  })

  .then(() => {
    // Database initialization successful, now setup the server
    const server = e();
    // Behind a reverse proxy (Nginx, Docker bridge, Cloudflare); trust local and private subnets so req.ip and req.protocol reflect the real visitor.
    server.set('trust proxy', ['loopback', 'linklocal', 'uniquelocal']);
    server.disable('x-powered-by');
    server.use(SecurityHeadersMiddleware);
    server.use(CanonicalHostMiddleware);

    server.use(bodyParser.json());
    server.use(bodyParser.urlencoded({ extended: true }));
    server.use(cookieParser());

    if (!process.env.JWT_SECRET) {
      Logger.ERROR('JWT_SECRET is not set: login and registration will fail until it is configured.');
    }

    // Brute-force protection for sign-in (runs before the auth controller).
    server.post('/api/auth/login', LoginRateLimitMiddleware);
    server.post(['/api/auth/forgot-password', '/api/auth/reset-password'], AuthRequestRateLimitMiddleware);
    server.get('/api/auth/google', AuthRequestRateLimitMiddleware);
    server.post(['/api/contact', '/api/contact/'], AuthRequestRateLimitMiddleware);

    // Agent API for the shop agent: service token instead of a user session.
    server.use('/api/agent/v1', AgentServiceAuthMiddleware);

    server.use('/api', AuthenticationMiddleware, VoucherRateLimitMiddleware, apiRouter);

    // Unknown API paths answer with the JSON envelope instead of falling through to Next.js.
    server.use('/api', (_req: Request, res: Response) => {
      new ApiResponse({ statusCode: 404, toastType: 'error', userMessages: ['Không tìm thấy API.'] }).send(res);
    });

    // Errors raised before a controller handles the request (e.g. malformed JSON body) also use the envelope.
    server.use(
      '/api',
      (error: { type?: string; status?: number }, _req: Request, res: Response, nextFn: NextFunction) => {
        if (res.headersSent) return nextFn(error);
        const isClientError = error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large';
        if (!isClientError) Logger.ERROR('Unhandled API error:', error);
        const statusCode = isClientError ? error.status || 400 : 500;
        const message = isClientError ? 'Dữ liệu gửi lên không hợp lệ.' : 'Đã có lỗi xảy ra, vui lòng thử lại sau.';
        new ApiResponse({ statusCode, toastType: 'error', userMessages: [message] }).send(res);
      },
    );

    // Uploaded images (product photos) stored on local disk
    server.use(
      PUBLIC_UPLOAD_PREFIX,
      e.static(FileStorageService.getUploadRoot(), { index: false, maxAge: '7d', fallthrough: false }),
    );

    // Handle API routes
    server.get('*', (req, res) => {
      return handle(req, res);
    });

    const sales = new SaleCampaignService();
    const reminders = new ReservationReminderService();
    const pawnReminders = new PawnReminderService();
    const customerNotifications = new CustomerNotificationService();
    const vouchers = new VoucherService();
    const dispatcher = new NotificationDispatchService();
    const orderSync = new OrderSyncService();
    const promotions = new PromotionService();
    const loyalty = new LoyaltyService();
    const reconciliation = new PromotionReconciliationService();
    const catalogHealth = new CatalogHealthService();
    const remind = () =>
      Promise.allSettled([
        sales.runWeekly(),
        reminders.run(),
        pawnReminders.run(),
        customerNotifications.runRestocks(),
        vouchers.runExpiryReminders(),
        new CommerceEmailService().run().then(() => dispatcher.dispatch()),
        // Refunds run on their own, so a failing email job never holds up money owed to customers.
        new PayOSPayoutService().reconcilePending().then(() => new RefundToSourceService().sweep()),
        orderSync.run(),
        promotions.ensureStandingOffers(),
        loyalty.creditMatured(),
        reconciliation.run(),
        catalogHealth.run(),
      ]).then((results) => {
        results.forEach((result, index) => {
          if (result.status === 'rejected')
            Logger.ERROR(
              `${['Weekly sale', 'Reservation', 'Pawn', 'Restock', 'Voucher expiry', 'Notification delivery', 'Refund', 'Order sync', 'Voucher drops', 'Loyalty points', 'Promotion reconciliation', 'Catalog health'][index]} jobs failed:`,
              result.reason,
            );
        });
      });
    if (process.env.DISABLE_BACKGROUND_JOBS !== 'true') {
      void remind();
      setInterval(() => void remind(), 60_000).unref();
    }

    // Start the server
    const port = process.env.PORT || 3000;
    server
      .listen(Number(port), process.env.HOST || '0.0.0.0', () => {
        Logger.INFO(`> Ready on http://localhost:${port} - Environment: ${process.env.NODE_ENV}`);
      })
      .on('error', (error) => {
        // e.g. EADDRINUSE: fail loudly instead of leaving a half-started process behind
        Logger.ERROR('Could not start the HTTP server:', error);
        process.exit(1);
      });
  })

  .catch((ex: any) => {
    // Handle any errors that occurred during preparation or database initialization
    Logger.ERROR('An error occurred during server startup:', ex);
    process.exit(1);
  });
