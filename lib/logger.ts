/**
 * OpenTelemetry Application Logging for POS-DEFAULT
 *
 * Configures OpenTelemetry LoggerProvider, BatchLogRecordProcessor, and OTLPLogExporter
 * to stream structured application logs to PostHog's regional logs endpoint.
 */

import { logs, SeverityNumber } from '@opentelemetry/api-logs';
import {
  LoggerProvider,
  BatchLogRecordProcessor,
  InMemoryLogRecordExporter,
  type LogRecordProcessor,
} from '@opentelemetry/sdk-logs';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { redactSensitiveData } from './redact';

export interface LogContext {
  [key: string]: any;
}

let loggerProviderInstance: LoggerProvider | null = null;
let hasWarnedMissingToken = false;

/**
 * Resolves the appropriate PostHog OTLP logs endpoint based on regional host configuration.
 */
export function getPostHogLogsEndpoint(rawHost?: string): string {
  const host = (rawHost || process.env.POSTHOG_HOST || process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com').trim();
  const cleanHost = host.replace(/\/+$/, '');

  if (cleanHost.includes('eu.') || cleanHost.includes('eu-') || cleanHost.includes('posthog.eu')) {
    return 'https://eu.i.posthog.com/i/v1/logs';
  }

  if (cleanHost === 'https://us.i.posthog.com' || cleanHost === 'https://app.posthog.com') {
    return 'https://us.i.posthog.com/i/v1/logs';
  }

  // Custom proxy or self-hosted endpoint
  if (cleanHost.endsWith('/i/v1/logs')) {
    return cleanHost;
  }
  return `${cleanHost}/i/v1/logs`;
}

/**
 * Resolves the deployment environment string using VERCEL_ENV with safe fallbacks.
 */
export function getDeploymentEnvironment(): string {
  // DEFX_ENVIRONMENT is set per deploy (Jenkins / Cloudflare vars) and is the
  // source of truth for routing error alerts to the dev or prod Slack channel.
  // NODE_ENV is "production" for every Cloudflare build, so it can't tell a dev
  // deploy from a prod one; it is only a fallback, and an unlabelled production
  // build is reported as production so real outages are never missed.
  const explicit = (
    process.env.DEFX_ENVIRONMENT ||
    process.env.NEXT_PUBLIC_DEFX_ENVIRONMENT ||
    process.env.VERCEL_ENV ||
    ''
  ).trim().toLowerCase();
  if (explicit) {
    return explicit === 'production' || explicit === 'prod' ? 'production' : 'development';
  }
  return process.env.NODE_ENV === 'production' ? 'production' : 'development';
}

/**
 * Initializes and returns the singleton OpenTelemetry LoggerProvider.
 */
export function getLoggerProvider(): LoggerProvider {
  if (loggerProviderInstance) {
    return loggerProviderInstance;
  }

  const token = (
    process.env.POSTHOG_PROJECT_TOKEN ||
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN ||
    ''
  ).trim();

  const environment = getDeploymentEnvironment();
  const resource = resourceFromAttributes({
    'service.name': 'pos-default',
    'app_name': 'pos-default',
    'application': 'pos-default',
    'deployment.environment': environment,
    'deployment_type': 'store_instance',
  });

  const processors: LogRecordProcessor[] = [];

  if (token) {
    const logsUrl = getPostHogLogsEndpoint();
    const otlpExporter = new OTLPLogExporter({
      url: logsUrl,
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    processors.push(
      new BatchLogRecordProcessor({
        exporter: otlpExporter,
        maxExportBatchSize: 256,
        scheduledDelayMillis: 1000,
      })
    );
  } else {
    // Missing configuration produces safe, understandable diagnostics
    if (!hasWarnedMissingToken && process.env.NODE_ENV !== 'test') {
      console.warn(
        '[OpenTelemetry Logs] POSTHOG_PROJECT_TOKEN is not configured. Log streaming to PostHog is disabled.'
      );
      hasWarnedMissingToken = true;
    }
    // Fall back to in-memory processor to safely absorb calls without failing
    processors.push(
      new BatchLogRecordProcessor({
        exporter: new InMemoryLogRecordExporter(),
      })
    );
  }

  loggerProviderInstance = new LoggerProvider({
    resource,
    processors,
  });

  // Register globally for any standard OpenTelemetry consumers
  logs.setGlobalLoggerProvider(loggerProviderInstance);

  return loggerProviderInstance;
}

/**
 * Convenience export of the singleton logger provider.
 */
export const loggerProvider = {
  get instance(): LoggerProvider {
    return getLoggerProvider();
  },
};

/**
 * Flushes all pending OpenTelemetry log records to the exporter.
 * Crucial for serverless environments and route handlers using after().
 */
export async function flushLogs(): Promise<void> {
  if (loggerProviderInstance) {
    try {
      await loggerProviderInstance.forceFlush();
    } catch (err) {
      if (process.env.NODE_ENV === 'development') {
        console.error('[OpenTelemetry Logs] Error during log flush:', err);
      }
    }
  }
}

/**
 * Shuts down the logger provider and releases exporter resources.
 */
export async function shutdownLogs(): Promise<void> {
  if (loggerProviderInstance) {
    try {
      await loggerProviderInstance.shutdown();
      loggerProviderInstance = null;
    } catch (err) {
      if (process.env.NODE_ENV === 'development') {
        console.error('[OpenTelemetry Logs] Error during log shutdown:', err);
      }
    }
  }
}

/**
 * Emits a structured log record to OpenTelemetry and console.
 */
function emitLog(
  severityNumber: SeverityNumber,
  severityText: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR',
  message: string,
  context?: LogContext
) {
  const sanitizedContext = context ? redactSensitiveData(context) : {};
  const provider = getLoggerProvider();
  const otelLogger = provider.getLogger('pos-default-logger');

  // Convert context keys to OpenTelemetry attribute primitives/strings
  const attributes: Record<string, string | number | boolean> = {};
  if (sanitizedContext && typeof sanitizedContext === 'object') {
    for (const [key, val] of Object.entries(sanitizedContext)) {
      if (val === null || val === undefined) continue;
      if (typeof val === 'object') {
        try {
          attributes[key] = JSON.stringify(val);
        } catch {
          attributes[key] = String(val);
        }
      } else {
        attributes[key] = val as string | number | boolean;
      }
    }
  }

  otelLogger.emit({
    severityNumber,
    severityText,
    body: message,
    attributes,
  });

  // Output to standard console for local development and server stdout inspection
  const consolePrefix = `[${severityText}] [pos-default] ${message}`;
  const hasDetails = Object.keys(attributes).length > 0;

  switch (severityText) {
    case 'DEBUG':
      if (process.env.NODE_ENV === 'development') {
        hasDetails ? console.debug(consolePrefix, sanitizedContext) : console.debug(consolePrefix);
      }
      break;
    case 'INFO':
      hasDetails ? console.info(consolePrefix, sanitizedContext) : console.info(consolePrefix);
      break;
    case 'WARN':
      hasDetails ? console.warn(consolePrefix, sanitizedContext) : console.warn(consolePrefix);
      break;
    case 'ERROR':
      hasDetails ? console.error(consolePrefix, sanitizedContext) : console.error(consolePrefix);
      break;
  }
}

/**
 * Reusable structured logging utility supporting DEBUG, INFO, WARN, and ERROR.
 */
export const log = {
  debug(message: string, context?: LogContext): void {
    emitLog(SeverityNumber.DEBUG, 'DEBUG', message, context);
  },

  info(message: string, context?: LogContext): void {
    emitLog(SeverityNumber.INFO, 'INFO', message, context);
  },

  warn(message: string, context?: LogContext): void {
    emitLog(SeverityNumber.WARN, 'WARN', message, context);
  },

  error(
    message: string,
    errorOrContext?: Error | LogContext,
    context?: LogContext
  ): void {
    let combinedContext: LogContext = {};

    if (errorOrContext instanceof Error) {
      combinedContext = {
        'error.name': errorOrContext.name,
        'error.message': errorOrContext.message,
        'error.stack': errorOrContext.stack,
        ...context,
      };
    } else if (errorOrContext && typeof errorOrContext === 'object') {
      combinedContext = { ...errorOrContext, ...context };
    } else if (context) {
      combinedContext = { ...context };
    }

    emitLog(SeverityNumber.ERROR, 'ERROR', message, combinedContext);
  },
};

