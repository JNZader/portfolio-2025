'use client';

import {
  Activity,
  AlertTriangle,
  CheckCircle,
  Clock,
  Database,
  LogOut,
  Mail,
  RefreshCw,
  Server,
  Settings,
  Shield,
  XCircle,
} from 'lucide-react';
import Image from 'next/image';
import { signOut } from 'next-auth/react';
import { useLocale } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { UptimeStatus } from './UptimeStatus';

interface HealthData {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  version: string;
  environment: string;
  uptime: number;
  responseTime: string;
  services: {
    database: string;
    redis?: string;
    email: string;
    env_config: string;
  };
}

interface AdminDashboardProps {
  user: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
}

const SKELETON_CARDS = Array.from({ length: 4 }, (_, i) => i);

function StatusIcon({ status }: Readonly<{ status: string }>) {
  switch (status) {
    case 'ok':
    case 'healthy':
      return <CheckCircle className="h-5 w-5 text-success" />;
    case 'degraded':
    case 'partial':
      return <AlertTriangle className="h-5 w-5 text-warning" />;
    case 'error':
    case 'unhealthy':
      return <XCircle className="h-5 w-5 text-error" />;
    default:
      return <AlertTriangle className="h-5 w-5 text-muted-foreground" />;
  }
}

function StatusBadge({ status }: Readonly<{ status: string }>) {
  const colors: Record<string, string> = {
    ok: 'bg-success/10 text-success border-success/20',
    healthy: 'bg-success/10 text-success border-success/20',
    degraded: 'bg-warning/10 text-warning border-warning/20',
    partial: 'bg-warning/10 text-warning border-warning/20',
    error: 'bg-error/10 text-error border-error/20',
    unhealthy: 'bg-error/10 text-error border-error/20',
    not_configured: 'bg-muted text-muted-foreground border-border',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${colors[status] ?? colors.not_configured}`}
    >
      {status.replace('_', ' ')}
    </span>
  );
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

export function AdminDashboard({ user }: Readonly<AdminDashboardProps>) {
  const locale = useLocale();
  const [health, setHealth] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const inFlightRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const fetchHealth = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]);
    try {
      setLoading(true);
      setError(null);
      const response = await fetch('/api/admin/health', { signal });
      const data = (await response.json().catch(() => null)) as
        | (HealthData & { error?: string })
        | null;

      // HTTP 503 with `services` payload means degraded health, not a fetch crash —
      // render the broken service cards so the operator sees which dependency failed.
      if ((response.ok || response.status === 503) && data?.services) {
        setHealth(data);
        setLastRefresh(new Date());
        return;
      }

      const detail =
        data && typeof data.error === 'string'
          ? data.error
          : `${response.status} ${response.statusText}`.trim();
      throw new Error(`Error ${response.status}: ${detail}`);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === 'TimeoutError') {
        setError('La consulta de salud tardó demasiado en responder');
        return;
      }
      setError(err instanceof Error ? err.message : 'Error al obtener datos de salud');
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();

    // Auto-refresh cada 30 segundos
    const interval = setInterval(fetchHealth, 30000);
    return () => {
      clearInterval(interval);
      abortRef.current?.abort();
    };
  }, [fetchHealth]);

  return (
    <div className="space-y-6">
      {/* Header con acciones */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Clock className="h-4 w-4" />
          <span>
            Última actualización:{' '}
            {lastRefresh
              ? lastRefresh.toLocaleTimeString('es-ES', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })
              : '--:--:--'}
          </span>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchHealth} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => signOut({ callbackUrl: '/' })}
            className="text-muted-foreground"
          >
            <LogOut className="mr-2 h-4 w-4" />
            Cerrar sesión
          </Button>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="rounded-lg border border-error/20 bg-error/10 p-4">
          <div className="flex items-center gap-2">
            <XCircle className="h-5 w-5 text-error" />
            <span className="font-medium text-error">Error</span>
          </div>
          <p className="mt-1 text-sm text-error">{error}</p>
        </div>
      )}

      {/* Loading state */}
      {loading && !health && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {SKELETON_CARDS.map((_, i) => (
            <Card key={`skeleton-${i.toString()}`}>
              <CardHeader className="pb-2">
                <div className="h-4 w-24 animate-pulse rounded bg-muted" />
              </CardHeader>
              <CardContent>
                <div className="h-8 w-16 animate-pulse rounded bg-muted" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Health data */}
      {health && (
        <>
          {/* Status Overview Cards */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Estado General
                </CardTitle>
                <Activity className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2">
                  <StatusIcon status={health.status} />
                  <span className="text-2xl font-bold capitalize">{health.status}</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Versión</CardTitle>
                <Server className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">v{health.version}</div>
                <p className="text-xs text-muted-foreground">{health.environment}</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Uptime</CardTitle>
                <Clock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{formatUptime(health.uptime)}</div>
                <p className="text-xs text-muted-foreground">Tiempo activo</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Tiempo de Respuesta
                </CardTitle>
                <RefreshCw className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{health.responseTime}</div>
                <p className="text-xs text-muted-foreground">Health check</p>
              </CardContent>
            </Card>
          </div>

          {/* Quick Actions */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <a
              href={locale === 'en' ? '/en/admin/newsletter' : '/admin/newsletter'}
              className="block transition-transform hover:scale-[1.02]"
            >
              <Card className="h-full bg-primary/5 border-primary/20 hover:border-primary/40 transition-colors cursor-pointer">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-primary">Newsletter</CardTitle>
                  <Mail className="h-4 w-4 text-primary" />
                </CardHeader>
                <CardContent>
                  <div className="text-xl font-bold text-foreground">Enviar</div>
                  <p className="text-xs text-muted-foreground">Crear nuevo broadcast</p>
                </CardContent>
              </Card>
            </a>
          </div>

          {/* Uptime Monitor + Services Status */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Uptime Robot Monitor */}
            <UptimeStatus />

            {/* Services Status */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  Estado de Servicios
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="divide-y divide-border">
                  {/* Database */}
                  <div className="flex items-center justify-between py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                        <Database className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium">Base de Datos</p>
                        <p className="text-sm text-muted-foreground">PostgreSQL / Prisma</p>
                      </div>
                    </div>
                    <StatusBadge status={health.services.database} />
                  </div>

                  {/* Redis */}
                  {health.services.redis !== undefined && (
                    <div className="flex items-center justify-between py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning/10">
                          <Server className="h-5 w-5 text-warning" />
                        </div>
                        <div>
                          <p className="font-medium">Rate Limiting &amp; Tokens</p>
                          <p className="text-sm text-muted-foreground">Upstash Redis</p>
                        </div>
                      </div>
                      <StatusBadge status={health.services.redis} />
                    </div>
                  )}

                  {/* Email */}
                  <div className="flex items-center justify-between py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-tertiary/10">
                        <Mail className="h-5 w-5 text-tertiary" />
                      </div>
                      <div>
                        <p className="font-medium">Servicio de Email</p>
                        <p className="text-sm text-muted-foreground">Resend</p>
                      </div>
                    </div>
                    <StatusBadge status={health.services.email} />
                  </div>

                  {/* Environment Config */}
                  <div className="flex items-center justify-between py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-success/10">
                        <Settings className="h-5 w-5 text-success" />
                      </div>
                      <div>
                        <p className="font-medium">Configuración</p>
                        <p className="text-sm text-muted-foreground">Variables de entorno</p>
                      </div>
                    </div>
                    <StatusBadge status={health.services.env_config} />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* User Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Sesión Actual
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4">
                {user.image && (
                  <Image
                    src={user.image}
                    alt={user.name ?? 'Avatar'}
                    width={48}
                    height={48}
                    className="h-12 w-12 rounded-full"
                  />
                )}
                <div>
                  <p className="font-medium">{user.name}</p>
                  <p className="text-sm text-muted-foreground">{user.email}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Raw JSON (collapsible) */}
          <details className="group">
            <summary className="cursor-pointer list-none">
              <div className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                <span className="transition-transform group-open:rotate-90">▶</span>
                <span>Ver datos JSON</span>
              </div>
            </summary>
            <pre className="mt-2 overflow-auto rounded-lg bg-muted p-4 text-xs">
              {JSON.stringify(health, null, 2)}
            </pre>
          </details>
        </>
      )}
    </div>
  );
}
