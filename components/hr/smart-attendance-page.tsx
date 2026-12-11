'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { HRPageHeader } from './components';
import {
  useRegisterFaceProfile,
  useSmartAttendanceHistory,
  useSmartAttendanceStatus,
  useSubmitSmartAttendance,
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
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';

type GpsUiState =
  | 'idle'
  | 'getting'
  | 'denied'
  | 'unavailable'
  | 'accuracy_insufficient'
  | 'outside_area'
  | 'verified'
  | 'failed';

interface CapturedGps {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  timestampIso: string;
  nearestOfficeName: string | null;
  distanceMeters: number | null;
}

function clientHaversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function SmartAttendancePage() {
  const { data: statusData, isLoading: statusLoading, error: statusError, refetch } =
    useSmartAttendanceStatus();
  const [historyPage, setHistoryPage] = useState(1);
  const { data: historyData, isLoading: historyLoading } = useSmartAttendanceHistory(
    historyPage,
    10,
  );

  const checkInMutation = useSubmitSmartAttendance('CHECK_IN');
  const checkOutMutation = useSubmitSmartAttendance('CHECK_OUT');
  const registerFaceMutation = useRegisterFaceProfile();

  // Local GPS state (never stored in TanStack Query)
  const [gpsState, setGpsState] = useState<GpsUiState>('idle');
  const [gpsMessage, setGpsMessage] = useState<string>('Klik Periksa Lokasi untuk memulai.');
  const [gpsData, setGpsData] = useState<CapturedGps | null>(null);

  // Local Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const enrollVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(null);

  // Face registration modal
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (enrollVideoRef.current) {
      enrollVideoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const attachStreamToVideo = useCallback((el: HTMLVideoElement | null) => {
    if (el && streamRef.current && el.srcObject !== streamRef.current) {
      el.srcObject = streamRef.current;
      el.play().catch(() => {});
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      if (capturedPreviewUrl) URL.revokeObjectURL(capturedPreviewUrl);
    };
  }, [stopCamera, capturedPreviewUrl]);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser Anda tidak mendukung akses kamera langsung (pastikan menggunakan HTTPS).');
      return;
    }
    try {
      stopCamera();
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch {
        // Fallback for desktop webcams that reject facingMode/resolution constraints
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      streamRef.current = stream;
      const targetVideo = enrollOpen ? enrollVideoRef.current : videoRef.current;
      if (targetVideo) {
        targetVideo.srcObject = stream;
        await targetVideo.play().catch(() => {});
      }
      setCameraActive(true);
    } catch (err: any) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setCameraError('Izin kamera ditolak. Mohon aktifkan izin kamera di browser.');
      } else if (err?.name === 'NotReadableError' || err?.name === 'TrackStartError') {
        setCameraError('Kamera sedang digunakan oleh tab atau aplikasi lain. Tutup aplikasi lain lalu coba lagi.');
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        setCameraError('Perangkat kamera tidak ditemukan di perangkat ini.');
      } else {
        setCameraError(`Kamera gagal diinisialisasi (${err?.name || 'Error'}).`);
      }
      setCameraActive(false);
    }
  }, [stopCamera, enrollOpen]);

  const captureSelfie = useCallback(() => {
    const video = enrollOpen ? enrollVideoRef.current : videoRef.current;
    if (!video || !cameraActive) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 720;
    canvas.height = video.videoHeight || 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        if (capturedPreviewUrl) URL.revokeObjectURL(capturedPreviewUrl);
        setCapturedBlob(blob);
        setCapturedPreviewUrl(URL.createObjectURL(blob));
        stopCamera();
      },
      'image/jpeg',
      0.9,
    );
  }, [cameraActive, capturedPreviewUrl, stopCamera, enrollOpen]);

  const retakeSelfie = useCallback(() => {
    if (capturedPreviewUrl) URL.revokeObjectURL(capturedPreviewUrl);
    setCapturedBlob(null);
    setCapturedPreviewUrl(null);
    startCamera();
  }, [capturedPreviewUrl, startCamera]);

  const verifyGpsLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsState('unavailable');
      setGpsMessage('Perangkat/browser tidak mendukung layanan GPS.');
      return;
    }

    const offices = statusData?.offices || [];
    if (offices.length === 0) {
      setGpsState('failed');
      setGpsMessage('Belum ada lokasi kantor aktif yang dikonfigurasi Admin.');
      return;
    }

    const timeoutMs = (offices[0]?.gps_timeout_sec || 30) * 1000;
    setGpsState('getting');
    setGpsMessage('Mengambil koordinat GPS Anda...');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        let nearest = offices[0];
        let minDist = clientHaversineMeters(
          latitude,
          longitude,
          nearest.latitude,
          nearest.longitude,
        );
        for (let i = 1; i < offices.length; i++) {
          const d = clientHaversineMeters(
            latitude,
            longitude,
            offices[i].latitude,
            offices[i].longitude,
          );
          if (d < minDist) {
            minDist = d;
            nearest = offices[i];
          }
        }

        const captured: CapturedGps = {
          latitude,
          longitude,
          accuracyMeters: accuracy,
          timestampIso: new Date(pos.timestamp || Date.now()).toISOString(),
          nearestOfficeName: nearest.name,
          distanceMeters: Math.round(minDist),
        };
        setGpsData(captured);

        if (accuracy > nearest.max_accuracy_m) {
          setGpsState('accuracy_insufficient');
          setGpsMessage(
            `Akurasi GPS (±${Math.round(accuracy)}m) melebihi batas maksimal (±${nearest.max_accuracy_m}m).`,
          );
          return;
        }
        if (minDist > nearest.geofence_radius_m) {
          setGpsState('outside_area');
          setGpsMessage(
            `Anda berada ${Math.round(minDist)}m dari ${nearest.name} (maksimal ${nearest.geofence_radius_m}m).`,
          );
          return;
        }

        setGpsState('verified');
        setGpsMessage(`Lokasi terverifikasi di ${nearest.name} (${Math.round(minDist)}m).`);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsState('denied');
          setGpsMessage('Izin lokasi ditolak. Mohon izinkan akses lokasi pada browser.');
        } else {
          setGpsState('unavailable');
          setGpsMessage('Sinyal GPS tidak tersedia atau timeout. Silakan coba lagi.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 0,
      },
    );
  }, [statusData]);

  const handleAttendanceSubmit = async (type: 'CHECK_IN' | 'CHECK_OUT') => {
    if (!gpsData || gpsState !== 'verified') {
      toast.error('Lokasi GPS harus terverifikasi terlebih dahulu.');
      return;
    }
    if (!capturedBlob) {
      toast.error('Silakan ambil foto selfie langsung dari kamera terlebih dahulu.');
      return;
    }

    const form = new FormData();
    form.append('photo', new File([capturedBlob], 'selfie.jpg', { type: 'image/jpeg' }));
    form.append('idempotencyKey', crypto.randomUUID());
    form.append('latitude', String(gpsData.latitude));
    form.append('longitude', String(gpsData.longitude));
    form.append('accuracyMeters', String(gpsData.accuracyMeters));
    form.append('locationTimestamp', gpsData.timestampIso);
    form.append('platform', 'WEB');
    form.append('deviceModel', navigator.platform || 'Web Browser');
    form.append('osVersion', navigator.userAgent.slice(0, 60));

    const mutation = type === 'CHECK_IN' ? checkInMutation : checkOutMutation;
    try {
      const res = await mutation.mutateAsync(form);
      const status = res?.event?.verificationStatus;
      if (status === 'Passed') {
        toast.success(
          `${type === 'CHECK_IN' ? 'Check-In' : 'Check-Out'} berhasil (${res.event.referenceNumber})`,
        );
      } else {
        toast.warning(
          `Absensi tercatat dengan status ${status} (${res?.event?.referenceNumber || ''})`,
        );
      }
      if (capturedPreviewUrl) URL.revokeObjectURL(capturedPreviewUrl);
      setCapturedBlob(null);
      setCapturedPreviewUrl(null);
    } catch (err: any) {
      toast.error(err?.message || 'Gagal mengirim absensi.');
    }
  };

  const handleFaceEnroll = async () => {
    if (!capturedBlob) {
      toast.error('Ambil foto selfie langsung terlebih dahulu.');
      return;
    }
    if (!consentAccepted) {
      toast.error('Anda harus menyetujui pemberitahuan privasi biometrik.');
      return;
    }
    const form = new FormData();
    form.append('photo', new File([capturedBlob], 'face-enroll.jpg', { type: 'image/jpeg' }));
    form.append('platform', 'WEB');
    form.append('consentAccepted', 'true');

    try {
      await registerFaceMutation.mutateAsync(form);
      toast.success('Profil wajah berhasil didaftarkan.');
      setEnrollOpen(false);
      setConsentAccepted(false);
      if (capturedPreviewUrl) URL.revokeObjectURL(capturedPreviewUrl);
      setCapturedBlob(null);
      setCapturedPreviewUrl(null);
    } catch (err: any) {
      toast.error(err?.message || 'Pendaftaran wajah gagal.');
    }
  };

  const gpsBadge = useMemo(() => {
    switch (gpsState) {
      case 'verified':
        return <Badge className="bg-emerald-500/15 text-emerald-500 border-emerald-500/30">Terverifikasi</Badge>;
      case 'getting':
        return <Badge variant="secondary">Mencari GPS...</Badge>;
      case 'denied':
      case 'unavailable':
      case 'failed':
        return <Badge variant="destructive">Gagal / Ditolak</Badge>;
      case 'accuracy_insufficient':
      case 'outside_area':
        return <Badge variant="destructive">Di Luar Area / Akurasi Rendah</Badge>;
      default:
        return <Badge variant="outline">Belum Dicek</Badge>;
    }
  }, [gpsState]);

  if (statusLoading) {
    return (
      <div className="p-4 sm:p-6 md:p-8 space-y-6">
        <Skeleton className="h-12 w-72 rounded-xl" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (statusError) {
    return (
      <div className="p-4 sm:p-6 md:p-8">
        <Alert variant="destructive">
          <ShieldAlert className="size-4" />
          <AlertTitle>Tidak Dapat Memuat Smart Attendance</AlertTitle>
          <AlertDescription>{(statusError as Error).message}</AlertDescription>
        </Alert>
      </div>
    );
  }

  const employee = statusData?.employee;
  const todayStatus = statusData?.todayStatus;
  const faceProfile = statusData?.faceProfile;
  const providerHealth = statusData?.providerHealth;
  const isSubmitting = checkInMutation.isPending || checkOutMutation.isPending;

  return (
    <div className="p-4 sm:p-6 md:p-8 flex-1 overflow-y-auto w-full min-w-0 max-w-full">
      <div className="w-full space-y-6 min-w-0 max-w-full">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <HRPageHeader
            title="Smart Photo Attendance"
            description="Absensi berbasis GPS Geofencing, Live Selfie, Liveness Detection, dan Face Matching."
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2">
              <RefreshCw className="size-3.5" />
              Refresh Status
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setEnrollOpen(true);
                startCamera();
              }}
              className="gap-2"
            >
              <UserCheck className="size-3.5" />
              {faceProfile ? 'Perbarui Profil Wajah' : 'Daftar Profil Wajah'}
            </Button>
          </div>
        </div>

        {/* Provider configuration warning if not configured */}
        {providerHealth && !providerHealth.configured && (
          <Alert variant="destructive">
            <ShieldAlert className="size-4" />
            <AlertTitle>Provider Biometrik Belum Dikonfigurasi</AlertTitle>
            <AlertDescription>
              Layanan Liveness & Face Matching ({providerHealth.providerName}) belum aktif di server.
              Hubungi Administrator untuk mengonfigurasi BIOMETRIC_PROVIDER_URL dan API Key.
            </AlertDescription>
          </Alert>
        )}

        {/* Employee & Today Summary */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="hm-gradient-border">
            <CardHeader className="pb-2">
              <CardDescription>Karyawan</CardDescription>
              <CardTitle className="text-base">{employee?.name}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {employee?.employeeCode} • {employee?.department}
            </CardContent>
          </Card>

          <Card className="hm-gradient-border">
            <CardHeader className="pb-2">
              <CardDescription>Tanggal & Jam Server</CardDescription>
              <CardTitle className="text-base flex items-center gap-1.5">
                <Clock className="size-4 text-primary" />
                {statusData?.attendanceDate}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              UTC: {statusData?.serverTime?.slice(11, 19)}
            </CardContent>
          </Card>

          <Card className="hm-gradient-border">
            <CardHeader className="pb-2">
              <CardDescription>Status Hari Ini</CardDescription>
              <CardTitle className="text-base">
                {todayStatus?.hasCheckedOut
                  ? 'Sudah Check-Out'
                  : todayStatus?.hasCheckedIn
                    ? 'Sudah Check-In'
                    : 'Belum Check-In'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Jadwal: {statusData?.policy?.workStartTime} - {statusData?.policy?.workEndTime}
            </CardContent>
          </Card>

          <Card className="hm-gradient-border">
            <CardHeader className="pb-2">
              <CardDescription>Profil Wajah</CardDescription>
              <CardTitle className="text-base flex items-center gap-1.5">
                {faceProfile ? (
                  <>
                    <ShieldCheck className="size-4 text-emerald-500" />
                    Terdaftar
                  </>
                ) : (
                  <>
                    <XCircle className="size-4 text-amber-500" />
                    Belum Terdaftar
                  </>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {faceProfile ? `Provider: ${faceProfile.provider_name}` : 'Wajib daftar sebelum absen'}
            </CardContent>
          </Card>
        </div>

        {/* Guided Verification Flow */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Step 1: GPS Geofencing */}
          <Card className="hm-gradient-border">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <MapPin className="size-4 text-primary" />
                  1. Verifikasi Lokasi GPS
                </CardTitle>
                {gpsBadge}
              </div>
              <CardDescription>
                GPS memverifikasi radius area kantor. Catatan: GPS tidak dapat membedakan lantai
                gedung (lantai dasar vs lantai 2).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl border border-border bg-muted/30 p-3.5 text-sm space-y-1.5">
                <div className="font-medium">{gpsMessage}</div>
                {gpsData && (
                  <div className="text-xs text-muted-foreground space-y-0.5">
                    <div>
                      Kantor Terdekat: <span className="text-foreground">{gpsData.nearestOfficeName}</span> • Jarak:{' '}
                      <span className="text-foreground">{gpsData.distanceMeters}m</span>
                    </div>
                    <div>
                      Koordinat: {gpsData.latitude.toFixed(6)}, {gpsData.longitude.toFixed(6)} • Akurasi: ±
                      {Math.round(gpsData.accuracyMeters)}m
                    </div>
                  </div>
                )}
              </div>

              <Button
                type="button"
                onClick={verifyGpsLocation}
                disabled={gpsState === 'getting'}
                className="w-full gap-2"
                variant={gpsState === 'verified' ? 'outline' : 'default'}
              >
                {gpsState === 'getting' ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <MapPin className="size-4" />
                )}
                {gpsState === 'verified' ? 'Perbarui Lokasi GPS' : 'Verifikasi Lokasi Sekarang'}
              </Button>
            </CardContent>
          </Card>

          {/* Step 2: Live Selfie Capture */}
          <Card className="hm-gradient-border">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Camera className="size-4 text-primary" />
                  2. Live Selfie (Kamera Langsung)
                </CardTitle>
                <Badge variant={capturedBlob ? 'default' : 'outline'}>
                  {capturedBlob ? 'Foto Siap' : cameraActive ? 'Kamera Aktif' : 'Standby'}
                </Badge>
              </div>
              <CardDescription>
                Unggah galeri dinonaktifkan. Pastikan wajah berada di dalam bingkai dan pencahayaan cukup.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {cameraError && (
                <Alert variant="destructive">
                  <AlertDescription>{cameraError}</AlertDescription>
                </Alert>
              )}

              <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-black/80 flex items-center justify-center">
                {capturedPreviewUrl ? (
                  <img
                    src={capturedPreviewUrl}
                    alt="Selfie Preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <>
                    <video
                      ref={(el) => {
                        videoRef.current = el;
                        attachStreamToVideo(el);
                      }}
                      autoPlay
                      playsInline
                      muted
                      className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                    />
                    {!cameraActive && (
                      <div className="text-center text-xs text-muted-foreground px-4">
                        Klik &quot;Aktifkan Kamera&quot; untuk mengambil selfie langsung.
                      </div>
                    )}
                    {cameraActive && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="h-44 w-36 rounded-full border-2 border-dashed border-primary/80" />
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {!cameraActive && !capturedBlob && (
                  <Button
                    type="button"
                    onClick={startCamera}
                    disabled={gpsState !== 'verified'}
                    className="flex-1 gap-2"
                  >
                    <Camera className="size-4" />
                    Aktifkan Kamera
                  </Button>
                )}
                {cameraActive && (
                  <Button type="button" onClick={captureSelfie} className="flex-1 gap-2">
                    <CheckCircle2 className="size-4" />
                    Ambil Foto Selfie
                  </Button>
                )}
                {capturedBlob && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={retakeSelfie}
                    className="flex-1 gap-2"
                  >
                    <RotateCcw className="size-4" />
                    Ulangi Foto
                  </Button>
                )}
              </div>

              <Separator />

              <div className="grid grid-cols-2 gap-3">
                <Button
                  type="button"
                  disabled={
                    !todayStatus?.canCheckIn ||
                    gpsState !== 'verified' ||
                    !capturedBlob ||
                    isSubmitting
                  }
                  onClick={() => handleAttendanceSubmit('CHECK_IN')}
                  className="gap-2"
                >
                  {checkInMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                  Check-In
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={
                    !todayStatus?.canCheckOut ||
                    gpsState !== 'verified' ||
                    !capturedBlob ||
                    isSubmitting
                  }
                  onClick={() => handleAttendanceSubmit('CHECK_OUT')}
                  className="gap-2"
                >
                  {checkOutMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                  Check-Out
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Today's & History Table */}
        <Card className="hm-gradient-border">
          <CardHeader>
            <CardTitle className="text-base">Riwayat Smart Attendance Saya</CardTitle>
            <CardDescription>Catatan check-in/out beserta status verifikasi & bukti watermark.</CardDescription>
          </CardHeader>
          <CardContent>
            {historyLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th className="py-2.5 pr-4">Ref</th>
                      <th className="py-2.5 pr-4">Tipe</th>
                      <th className="py-2.5 pr-4">Waktu Server</th>
                      <th className="py-2.5 pr-4">Kantor / Jarak</th>
                      <th className="py-2.5 pr-4">Liveness / Face</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5">Bukti</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(historyData?.items || []).map((item: any) => (
                      <tr key={item.id} className="border-b border-border/50">
                        <td className="py-2.5 pr-4 font-mono text-xs">{item.referenceNumber}</td>
                        <td className="py-2.5 pr-4">
                          <Badge variant={item.eventType === 'CHECK_IN' ? 'default' : 'secondary'}>
                            {item.eventType === 'CHECK_IN' ? 'Check-In' : 'Check-Out'}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-4 text-xs">
                          {new Date(item.serverTimestamp).toLocaleString('id-ID')}
                        </td>
                        <td className="py-2.5 pr-4 text-xs">
                          {item.officeName || '-'} ({Math.round(item.distanceMeters)}m)
                        </td>
                        <td className="py-2.5 pr-4 text-xs">
                          {item.livenessStatus} / {item.faceMatchStatus}
                        </td>
                        <td className="py-2.5 pr-4">
                          <Badge
                            variant={
                              item.verificationStatus === 'Passed'
                                ? 'default'
                                : item.verificationStatus === 'Review Required'
                                  ? 'secondary'
                                  : 'destructive'
                            }
                          >
                            {item.verificationStatus}
                          </Badge>
                        </td>
                        <td className="py-2.5">
                          {item.watermarkedUrl && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setPreviewUrl(item.watermarkedUrl)}
                              className="gap-1.5 h-7 text-xs"
                            >
                              <Eye className="size-3.5" />
                              Lihat
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {(historyData?.items || []).length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-muted-foreground text-xs">
                          Belum ada riwayat Smart Attendance.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {historyData && historyData.total > historyData.pageSize && (
              <div className="flex items-center justify-end gap-2 mt-4">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={historyPage <= 1}
                  onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </Button>
                <span className="text-xs text-muted-foreground">Halaman {historyPage}</span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={historyPage * historyData.pageSize >= historyData.total}
                  onClick={() => setHistoryPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Face Enrollment Dialog */}
        <Dialog
          open={enrollOpen}
          onOpenChange={(open) => {
            setEnrollOpen(open);
            if (!open) stopCamera();
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Pendaftaran Profil Wajah</DialogTitle>
              <DialogDescription>
                Foto wajah live digunakan khusus untuk verifikasi kehadiran karyawan sesuai kebijakan
                privasi data (UU PDP).
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              {cameraError && (
                <Alert variant="destructive">
                  <AlertDescription className="flex items-center justify-between gap-2">
                    <span>{cameraError}</span>
                    <Button type="button" size="sm" variant="outline" onClick={startCamera}>
                      Coba Lagi
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
              <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-black/80 flex items-center justify-center">
                {capturedPreviewUrl ? (
                  <img src={capturedPreviewUrl} alt="Enroll Preview" className="h-full w-full object-cover" />
                ) : (
                  <video
                    ref={(el) => {
                      enrollVideoRef.current = el;
                      attachStreamToVideo(el);
                    }}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="flex gap-2">
                {!capturedBlob ? (
                  <Button type="button" onClick={captureSelfie} className="w-full">
                    Ambil Foto Wajah
                  </Button>
                ) : (
                  <Button type="button" variant="outline" onClick={retakeSelfie} className="w-full">
                    Ulangi Foto
                  </Button>
                )}
              </div>
              <label className="flex items-start gap-2 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Saya menyetujui pemrosesan data biometrik wajah saya untuk verifikasi kehadiran
                  HAISYS ERP.
                </span>
              </label>
            </div>
            <DialogFooter>
              <Button
                type="button"
                disabled={!capturedBlob || !consentAccepted || registerFaceMutation.isPending}
                onClick={handleFaceEnroll}
              >
                {registerFaceMutation.isPending && <Loader2 className="size-4 animate-spin mr-2" />}
                Simpan Profil Wajah
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Watermarked Evidence Preview Dialog */}
        <Dialog open={Boolean(previewUrl)} onOpenChange={() => setPreviewUrl(null)}>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>Bukti Absensi (Watermarked)</DialogTitle>
            </DialogHeader>
            {previewUrl && (
              <img src={previewUrl} alt="Watermarked Evidence" className="w-full rounded-xl border border-border" />
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
