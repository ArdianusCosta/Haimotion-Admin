'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Crosshair,
  Eye,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { HRPageHeader } from './components';
import {
  useAdminAttendanceOverview,
  useAdminAttendanceRecords,
  useAdminAttendanceSettings,
  useAdminLiveMonitoring,
  useAdminReviewDetail,
  useDeleteOfficeLocation,
  useReviewAttendanceEvent,
  useUpdateAdminPolicySettings,
  useUpsertOfficeLocation,
} from './queries/smart-attendance';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

type AdminSubTab = 'overview' | 'records' | 'settings';

export function SmartAttendanceAdmin({
  initialTab = 'overview',
  standalone = false,
}: {
  initialTab?: AdminSubTab;
  standalone?: boolean;
} = {}) {
  const [subTab, setSubTab] = useState<AdminSubTab>(initialTab);
  const [reviewEventId, setReviewEventId] = useState<number | null>(null);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  const isSettingsMode = initialTab === 'settings';

  const content = (
    <div className="space-y-6">
      {!isSettingsMode && (
        <div className="flex flex-wrap items-center gap-2 bg-muted/40 p-1.5 rounded-xl border border-border/60 w-fit">
          <button
            type="button"
            onClick={() => setSubTab('overview')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
              subTab === 'overview'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Activity className="size-3.5" />
            Overview & Live Monitoring
          </button>
          <button
            type="button"
            onClick={() => setSubTab('records')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
              subTab === 'records'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <ShieldCheck className="size-3.5" />
            Records & Review Bukti
          </button>
        </div>
      )}

      {isSettingsMode ? (
        <SettingsPanel />
      ) : (
        <>
          {subTab === 'overview' && <OverviewAndLivePanel onSelectReview={setReviewEventId} />}
          {subTab === 'records' && <RecordsPanel onSelectReview={setReviewEventId} />}
        </>
      )}

      <VerificationReviewDialog
        eventId={reviewEventId}
        onClose={() => setReviewEventId(null)}
      />
    </div>
  );

  if (!standalone) return content;

  return (
    <div className="p-4 sm:p-6 md:p-8 flex-1 overflow-y-auto w-full min-w-0 max-w-full">
      <div className="w-full space-y-6 min-w-0 max-w-full">
        <HRPageHeader
          title={isSettingsMode ? 'Pengaturan Smart Attendance' : 'Monitoring Smart Attendance'}
          description={
            isSettingsMode
              ? 'Kelola lokasi kantor geofence, batas akurasi GPS, dan kebijakan absensi.'
              : 'Pantau kehadiran live serta review bukti verifikasi foto dan GPS.'
          }
        />
        {content}
      </div>
    </div>
  );
}

function OverviewAndLivePanel({ onSelectReview }: { onSelectReview: (id: number) => void }) {
  const { data: overview, isLoading: overviewLoading } = useAdminAttendanceOverview();
  const { data: liveData, isLoading: liveLoading } = useAdminLiveMonitoring(25);

  const kpis = [
    { label: 'Total Karyawan Aktif', value: overview?.totalEmployees ?? 0 },
    { label: 'Hadir Hari Ini', value: overview?.presentToday ?? 0 },
    { label: 'Belum Check-In', value: overview?.notYetCheckedIn ?? 0 },
    { label: 'Terlambat', value: overview?.lateArrivals ?? 0 },
    { label: 'Pulang Awal', value: overview?.earlyDepartures ?? 0 },
    { label: 'Selesai Check-Out', value: overview?.checkOutCompleted ?? 0 },
    { label: 'Gagal Verifikasi', value: overview?.verificationFailures ?? 0 },
    { label: 'Butuh Review Admin', value: overview?.requiringReview ?? 0 },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {overviewLoading
          ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)
          : kpis.map((kpi) => (
              <Card key={kpi.label} className="hm-gradient-border">
                <CardHeader className="pb-1">
                  <CardDescription className="text-xs">{kpi.label}</CardDescription>
                  <CardTitle className="text-2xl">{kpi.value}</CardTitle>
                </CardHeader>
              </Card>
            ))}
      </div>

      <Card className="hm-gradient-border">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Live Attendance Monitoring</CardTitle>
              <CardDescription>Auto-refresh setiap 20 detik dari server HAISYS.</CardDescription>
            </div>
            <Badge variant="outline" className="text-xs">
              Live Polling
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {liveLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-4">Karyawan</th>
                    <th className="py-2 pr-4">Aktivitas</th>
                    <th className="py-2 pr-4">Waktu</th>
                    <th className="py-2 pr-4">Kantor / Jarak</th>
                    <th className="py-2 pr-4">Verifikasi</th>
                    <th className="py-2 pr-4">Bukti</th>
                    <th className="py-2">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {(liveData?.items || []).map((ev: any) => (
                    <tr key={ev.id} className="border-b border-border/50">
                      <td className="py-2.5 pr-4">
                        <div className="font-medium text-xs">{ev.employee?.name}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {ev.employee?.department}
                        </div>
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge variant={ev.eventType === 'CHECK_IN' ? 'default' : 'secondary'}>
                          {ev.eventType === 'CHECK_IN' ? 'Check-In' : 'Check-Out'}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-4 text-xs">
                        {new Date(ev.serverTimestamp).toLocaleString('id-ID')}
                      </td>
                      <td className="py-2.5 pr-4 text-xs">
                        {ev.officeName || '-'} ({Math.round(ev.distanceMeters)}m)
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge
                          variant={
                            ev.verificationStatus === 'Passed'
                              ? 'default'
                              : ev.verificationStatus === 'Review Required'
                                ? 'secondary'
                                : 'destructive'
                          }
                        >
                          {ev.verificationStatus}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-4">
                        {ev.watermarkedUrl ? (
                          <img
                            src={ev.watermarkedUrl}
                            alt="Thumb"
                            className="h-9 w-12 rounded object-cover border border-border"
                          />
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="py-2.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs gap-1"
                          onClick={() => onSelectReview(ev.id)}
                        >
                          <Eye className="size-3.5" />
                          Detail
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {(liveData?.items || []).length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-xs text-muted-foreground">
                        Belum ada aktivitas Smart Attendance.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function RecordsPanel({ onSelectReview }: { onSelectReview: (id: number) => void }) {
  const [search, setSearch] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('ALL');
  const [eventType, setEventType] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useAdminAttendanceRecords({
    search,
    verificationStatus,
    eventType,
    dateFrom,
    dateTo,
    page,
    pageSize: 20,
  });

  return (
    <Card className="hm-gradient-border">
      <CardHeader>
        <CardTitle className="text-base">Data Kehadiran & Antrean Review</CardTitle>
        <CardDescription>Filter berdasarkan karyawan, tanggal, tipe, atau status verifikasi.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="size-3.5 absolute left-3 top-3 text-muted-foreground" />
            <Input
              placeholder="Cari nama / ref..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-8 h-9 text-xs"
            />
          </div>
          <select
            value={eventType}
            onChange={(e) => {
              setEventType(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-border bg-background px-3 text-xs"
          >
            <option value="ALL">Semua Tipe</option>
            <option value="CHECK_IN">Check-In</option>
            <option value="CHECK_OUT">Check-Out</option>
          </select>
          <select
            value={verificationStatus}
            onChange={(e) => {
              setVerificationStatus(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-border bg-background px-3 text-xs"
          >
            <option value="ALL">Semua Status</option>
            <option value="Passed">Passed</option>
            <option value="Review Required">Review Required</option>
            <option value="Failed">Failed</option>
          </select>
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="h-9 text-xs"
          />
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className="h-9 text-xs"
          />
        </div>

        {isLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Ref</th>
                  <th className="py-2 pr-3">Karyawan</th>
                  <th className="py-2 pr-3">Waktu</th>
                  <th className="py-2 pr-3">Jarak / GPS</th>
                  <th className="py-2 pr-3">Risk</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Review</th>
                </tr>
              </thead>
              <tbody>
                {(data?.items || []).map((ev: any) => (
                  <tr key={ev.id} className="border-b border-border/50">
                    <td className="py-2 pr-3 font-mono text-xs">{ev.referenceNumber}</td>
                    <td className="py-2 pr-3 text-xs">
                      <div className="font-medium">{ev.employee?.name}</div>
                      <div className="text-[11px] text-muted-foreground">{ev.platform}</div>
                    </td>
                    <td className="py-2 pr-3 text-xs">
                      {new Date(ev.serverTimestamp).toLocaleString('id-ID')}
                    </td>
                    <td className="py-2 pr-3 text-xs">
                      {Math.round(ev.distanceMeters)}m (±{Math.round(ev.gpsAccuracyMeters)}m)
                    </td>
                    <td className="py-2 pr-3 text-xs">{ev.riskScore}</td>
                    <td className="py-2 pr-3">
                      <Badge
                        variant={
                          ev.verificationStatus === 'Passed'
                            ? 'default'
                            : ev.verificationStatus === 'Review Required'
                              ? 'secondary'
                              : 'destructive'
                        }
                      >
                        {ev.verificationStatus}
                      </Badge>
                    </td>
                    <td className="py-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs gap-1"
                        onClick={() => onSelectReview(ev.id)}
                      >
                        <Eye className="size-3.5" />
                        Periksa
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.total > data.pageSize && (
          <div className="flex items-center justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </Button>
            <span className="text-xs text-muted-foreground">Halaman {page}</span>
            <Button
              size="sm"
              variant="outline"
              disabled={page * data.pageSize >= data.total}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function VerificationReviewDialog({
  eventId,
  onClose,
}: {
  eventId: number | null;
  onClose: () => void;
}) {
  const { data, isLoading } = useAdminReviewDetail(eventId);
  const reviewMutation = useReviewAttendanceEvent();
  const [notes, setNotes] = useState('');

  const handleDecision = async (decision: 'Approved' | 'Rejected') => {
    if (!eventId) return;
    try {
      await reviewMutation.mutateAsync({ eventId, decision, notes });
      toast.success(`Keputusan review (${decision}) tersimpan.`);
      setNotes('');
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Gagal menyimpan keputusan review.');
    }
  };

  return (
    <Dialog open={Boolean(eventId)} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Review Verifikasi Kehadiran</DialogTitle>
          <DialogDescription>
            Bandingkan foto asli dan foto watermarked beserta sinyal risiko sebelum mengambil keputusan.
          </DialogDescription>
        </DialogHeader>

        {isLoading || !data ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="font-semibold mb-1.5">Foto Asli (Original)</div>
                {data.originalUrl ? (
                  <img
                    src={data.originalUrl}
                    alt="Original"
                    className="w-full rounded-xl border border-border"
                  />
                ) : (
                  <div className="p-6 border rounded-xl text-muted-foreground">Tidak tersedia</div>
                )}
              </div>
              <div>
                <div className="font-semibold mb-1.5">Foto Watermarked</div>
                {data.watermarkedUrl ? (
                  <img
                    src={data.watermarkedUrl}
                    alt="Watermarked"
                    className="w-full rounded-xl border border-border"
                  />
                ) : (
                  <div className="p-6 border rounded-xl text-muted-foreground">Tidak tersedia</div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl border border-border p-3 bg-muted/20">
              <div>
                <span className="text-muted-foreground">Karyawan:</span>{' '}
                <strong className="text-foreground">{data.employee?.name}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Ref:</span>{' '}
                <strong className="font-mono">{data.referenceNumber}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Jarak Kantor:</span>{' '}
                <strong>{Math.round(data.distanceMeters)}m</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Koordinat:</span>{' '}
                <strong>
                  {data.latitude?.toFixed(6)}, {data.longitude?.toFixed(6)}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground">Akurasi GPS:</span>{' '}
                <strong>±{Math.round(data.gpsAccuracyMeters)}m</strong>
              </div>
              <div>
                <span className="text-muted-foreground">IP / Platform:</span>{' '}
                <strong>
                  {data.ipAddress} ({data.platform})
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground">Liveness:</span>{' '}
                <strong>{data.livenessStatus}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Face Match:</span>{' '}
                <strong>{data.faceMatchStatus}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Risk Score:</span>{' '}
                <strong>{data.riskScore}</strong>
              </div>
            </div>

            {data.riskSignals?.length > 0 && (
              <Alert variant="destructive">
                <ShieldAlert className="size-4" />
                <AlertTitle>Sinyal Risiko Terdeteksi</AlertTitle>
                <AlertDescription>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {data.riskSignals.map((s: any, i: number) => (
                      <li key={i}>
                        [{s.severity}] {s.message}
                      </li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label>Catatan Review Admin</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Alasan persetujuan atau penolakan..."
                rows={2}
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="destructive"
                disabled={reviewMutation.isPending}
                onClick={() => handleDecision('Rejected')}
                className="gap-1.5"
              >
                <XCircle className="size-4" />
                Tolak
              </Button>
              <Button
                type="button"
                disabled={reviewMutation.isPending}
                onClick={() => handleDecision('Approved')}
                className="gap-1.5"
              >
                {reviewMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                Setujui Kehadiran
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SettingsPanel() {
  const { data, isLoading } = useAdminAttendanceSettings();
  const updatePolicy = useUpdateAdminPolicySettings();
  const upsertLocation = useUpsertOfficeLocation();
  const deleteLocation = useDeleteOfficeLocation();

  const emptyLocForm = {
    id: undefined as number | undefined,
    name: '',
    address: '',
    latitude: '',
    longitude: '',
    geofence_radius_m: '100',
    max_accuracy_m: '150',
    max_location_age_sec: '60',
    gps_timeout_sec: '30',
  };

  const [locForm, setLocForm] = useState(emptyLocForm);
  const [detectingGps, setDetectingGps] = useState(false);

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  const settings = data?.settings;
  const locations = data?.locations || [];
  const providerHealth = data?.providerHealth;

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await upsertLocation.mutateAsync({
        id: locForm.id,
        name: locForm.name,
        address: locForm.address,
        latitude: Number(locForm.latitude),
        longitude: Number(locForm.longitude),
        geofence_radius_m: Number(locForm.geofence_radius_m),
        max_accuracy_m: Number(locForm.max_accuracy_m),
        max_location_age_sec: Number(locForm.max_location_age_sec),
        gps_timeout_sec: Number(locForm.gps_timeout_sec),
        is_active: true,
      });
      toast.success(locForm.id ? 'Lokasi kantor berhasil diperbarui.' : 'Lokasi kantor berhasil ditambahkan.');
      setLocForm(emptyLocForm);
    } catch (err: any) {
      toast.error(err?.message || 'Gagal menyimpan lokasi.');
    }
  };

  const handleEditLocation = (loc: any) => {
    setLocForm({
      id: loc.id,
      name: loc.name || '',
      address: loc.address || '',
      latitude: String(loc.latitude ?? ''),
      longitude: String(loc.longitude ?? ''),
      geofence_radius_m: String(loc.geofence_radius_m ?? 100),
      max_accuracy_m: String(loc.max_accuracy_m ?? 150),
      max_location_age_sec: String(loc.max_location_age_sec ?? 60),
      gps_timeout_sec: String(loc.gps_timeout_sec ?? 30),
    });
  };

  const handleDeleteLocation = async (loc: any) => {
    try {
      await deleteLocation.mutateAsync(loc.id);
      if (locForm.id === loc.id) setLocForm(emptyLocForm);
      toast.success(`Lokasi "${loc.name}" dihapus.`);
    } catch (err: any) {
      toast.error(err?.message || 'Gagal menghapus lokasi.');
    }
  };

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      toast.error('Browser tidak mendukung GPS.');
      return;
    }
    setDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocForm((prev) => ({
          ...prev,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
        }));
        setDetectingGps(false);
        toast.success(`Koordinat terisi (akurasi ±${Math.round(pos.coords.accuracy)}m).`);
      },
      (err) => {
        setDetectingGps(false);
        toast.error(err.message || 'Gagal mengambil koordinat GPS.');
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card className="hm-gradient-border">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <MapPin className="size-4 text-primary" />
            Lokasi Kantor & Geofencing
          </CardTitle>
          <CardDescription>
            Konfigurasi koordinat kantor, radius meter, batas akurasi GPS, dan timeout.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            {locations.map((loc: any) => (
              <div
                key={loc.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-border p-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold truncate">{loc.name}</div>
                  <div className="text-muted-foreground">
                    {loc.latitude}, {loc.longitude} • Radius {loc.geofence_radius_m}m • Max Acc ±
                    {loc.max_accuracy_m}m
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    title="Edit Lokasi"
                    onClick={() => handleEditLocation(loc)}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-7 text-rose-500 hover:text-rose-600"
                    title="Hapus Lokasi"
                    disabled={deleteLocation.isPending}
                    onClick={() => handleDeleteLocation(loc)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                  <Switch
                    checked={loc.is_active}
                    onCheckedChange={(checked) =>
                      upsertLocation.mutate({ ...loc, is_active: checked })
                    }
                  />
                </div>
              </div>
            ))}
            {locations.length === 0 && (
              <div className="text-xs text-muted-foreground">Belum ada lokasi kantor.</div>
            )}
          </div>

          <form onSubmit={handleSaveLocation} className="space-y-3 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold">
                {locForm.id ? `Edit Lokasi: ${locForm.name}` : 'Tambah Lokasi Baru'}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleUseCurrentGps}
                disabled={detectingGps}
                className="h-7 gap-1 text-[11px]"
              >
                {detectingGps ? <Loader2 className="size-3 animate-spin" /> : <Crosshair className="size-3" />}
                Ambil Koordinat Saya
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Nama Kantor</Label>
                <Input
                  required
                  placeholder="Contoh: Kantor Pusat"
                  value={locForm.name}
                  onChange={(e) => setLocForm({ ...locForm, name: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Alamat</Label>
                <Input
                  required
                  placeholder="Alamat kantor"
                  value={locForm.address}
                  onChange={(e) => setLocForm({ ...locForm, address: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Latitude</Label>
                <Input
                  required
                  type="number"
                  step="any"
                  placeholder="-6.2000"
                  value={locForm.latitude}
                  onChange={(e) => setLocForm({ ...locForm, latitude: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Longitude</Label>
                <Input
                  required
                  type="number"
                  step="any"
                  placeholder="106.8166"
                  value={locForm.longitude}
                  onChange={(e) => setLocForm({ ...locForm, longitude: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Radius Geofence (meter)</Label>
                <Input
                  type="number"
                  min={10}
                  placeholder="100"
                  value={locForm.geofence_radius_m}
                  onChange={(e) => setLocForm({ ...locForm, geofence_radius_m: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Max Akurasi GPS (meter)</Label>
                <Input
                  type="number"
                  min={5}
                  placeholder="150"
                  value={locForm.max_accuracy_m}
                  onChange={(e) => setLocForm({ ...locForm, max_accuracy_m: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" disabled={upsertLocation.isPending} className="gap-1.5">
                <Plus className="size-3.5" />
                {locForm.id ? 'Update Lokasi' : 'Simpan Lokasi'}
              </Button>
              {locForm.id && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setLocForm(emptyLocForm)}
                >
                  Batal Edit
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="hm-gradient-border">
        <CardHeader>
          <CardTitle className="text-base">Kebijakan Verifikasi & Provider</CardTitle>
          <CardDescription>
            Status Provider: <strong>{providerHealth?.providerName}</strong> (
            {providerHealth?.configured ? 'Aktif' : 'Belum Dikonfigurasi'})
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          {settings && (
            <>
              <div className="flex items-center justify-between">
                <span>Wajib Liveness Detection</span>
                <Switch
                  checked={settings.require_liveness}
                  onCheckedChange={(v) => updatePolicy.mutate({ require_liveness: v })}
                />
              </div>
              <div className="flex items-center justify-between">
                <span>Wajib Face Matching</span>
                <Switch
                  checked={settings.require_face_match}
                  onCheckedChange={(v) => updatePolicy.mutate({ require_face_match: v })}
                />
              </div>
              <div className="flex items-center justify-between">
                <span>Blokir Mock Location</span>
                <Switch
                  checked={settings.block_mock_location}
                  onCheckedChange={(v) => updatePolicy.mutate({ block_mock_location: v })}
                />
              </div>
              <div className="flex items-center justify-between">
                <span>Kirim Soft-Fail ke Antrean Review Admin</span>
                <Switch
                  checked={settings.allow_review_on_soft_fail}
                  onCheckedChange={(v) => updatePolicy.mutate({ allow_review_on_soft_fail: v })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
                <div>
                  <Label className="text-xs">Jam Masuk</Label>
                  <Input
                    defaultValue={settings.work_start_time}
                    onBlur={(e) => updatePolicy.mutate({ work_start_time: e.target.value })}
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs">Jam Pulang</Label>
                  <Input
                    defaultValue={settings.work_end_time}
                    onBlur={(e) => updatePolicy.mutate({ work_end_time: e.target.value })}
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs">Retensi Bukti (Hari)</Label>
                  <Input
                    type="number"
                    defaultValue={settings.evidence_retention_days}
                    onBlur={(e) =>
                      updatePolicy.mutate({ evidence_retention_days: Number(e.target.value) })
                    }
                    className="h-8 text-xs mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs">Toleransi Terlambat (Menit)</Label>
                  <Input
                    type="number"
                    defaultValue={settings.late_grace_minutes}
                    onBlur={(e) =>
                      updatePolicy.mutate({ late_grace_minutes: Number(e.target.value) })
                    }
                    className="h-8 text-xs mt-1"
                  />
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
