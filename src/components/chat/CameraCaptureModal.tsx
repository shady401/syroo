import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Eye,
  EyeOff,
  RefreshCw,
  RotateCcw,
  Send,
  Square,
  Upload,
  Video,
  X,
} from "lucide-react";

export interface CameraCaptureResult {
  file: File;
  caption: string;
  isSpoiler: boolean;
  isViewOnce: boolean;
}

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onSend: (result: CameraCaptureResult) => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  open,
  onClose,
  onSend,
}) => {
  const [mode, setMode] = useState<"photo" | "video">("photo");
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [videoSeconds, setVideoSeconds] = useState(0);

  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [isViewOnce, setIsViewOnce] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const photoFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const videoFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const stopStream = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsRecordingVideo(false);
    setCameraReady(false);
  }, []);

  const clearCaptured = useCallback(() => {
    if (capturedUrl) {
      URL.revokeObjectURL(capturedUrl);
    }
    setCapturedFile(null);
    setCapturedUrl(null);
    setCaption("");
    setIsSpoiler(false);
    setIsViewOnce(false);
    setVideoSeconds(0);
  }, [capturedUrl]);

  const startCamera = useCallback(async () => {
    stopStream();
    setCameraError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError("Live camera is not supported in this browser. You can still pick or capture media from your device.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: mode === "video",
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraReady(true);
    } catch {
      // Fallback if audio or facingMode constraint failed
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
        streamRef.current = fallbackStream;
        if (videoRef.current) {
          videoRef.current.srcObject = fallbackStream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      } catch {
        setCameraError("Camera access was denied or no camera was detected on this device.");
      }
    }
  }, [facingMode, mode, stopStream]);

  useEffect(() => {
    if (!open) {
      stopStream();
      clearCaptured();
      return;
    }
    if (!capturedFile) {
      void startCamera();
    }
    return () => {
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, facingMode, mode, Boolean(capturedFile)]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const formatTimer = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `syroo-photo-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        stopStream();
        setCapturedFile(file);
        setCapturedUrl(URL.createObjectURL(file));
      },
      "image/jpeg",
      0.92
    );
  };

  const handleToggleVideoRecord = () => {
    if (isRecordingVideo) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      try {
        recorderRef.current?.stop();
      } catch {
        // ignore
      }
      setIsRecordingVideo(false);
      return;
    }

    const stream = streamRef.current;
    if (!stream) return;

    chunksRef.current = [];
    const preferredTypes = [
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    const supportedType = preferredTypes.find(
      (t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)
    );

    try {
      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const mime = recorder.mimeType || supportedType || "video/webm";
        const ext = mime.includes("mp4") ? "mp4" : "webm";
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size > 0) {
          const file = new File([blob], `syroo-video-${Date.now()}.${ext}`, { type: mime });
          stopStream();
          setCapturedFile(file);
          setCapturedUrl(URL.createObjectURL(file));
        }
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecordingVideo(true);
      setVideoSeconds(0);
      timerRef.current = setInterval(() => {
        setVideoSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      setCameraError("Video recording is not supported in this browser.");
    }
  };

  const handleFallbackFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    stopStream();
    setCapturedFile(file);
    setCapturedUrl(URL.createObjectURL(file));
  };

  const handleSendCaptured = () => {
    if (!capturedFile) return;
    onSend({
      file: capturedFile,
      caption: caption.trim(),
      isSpoiler,
      isViewOnce,
    });
    clearCaptured();
    onClose();
  };

  const isCapturedVideo = capturedFile?.type.startsWith("video/");

  return (
    <div
      data-testid="camera-capture-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Camera capture"
      className="fixed inset-0 z-[9999] bg-black/95 backdrop-blur-md flex flex-col text-white"
    >
      {/* Top Bar */}
      <div className="h-14 shrink-0 px-4 flex items-center justify-between border-b border-white/10 bg-[#050505]">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
          <span className="text-sm font-semibold tracking-tight">
            {capturedFile ? (isCapturedVideo ? "Preview Video" : "Preview Photo") : mode === "photo" ? "Camera · Photo" : "Camera · Video"}
          </span>
        </div>

        {isRecordingVideo && (
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-500/20 border border-red-500/40 text-xs font-mono text-red-400 tabular-nums">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            <span>{formatTimer(videoSeconds)}</span>
          </div>
        )}

        {!capturedFile && !isRecordingVideo && (
          <button
            type="button"
            onClick={() => setFacingMode((f) => (f === "environment" ? "user" : "environment"))}
            aria-label="Switch camera"
            className="h-9 px-3 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Flip</span>
          </button>
        )}
      </div>

      {/* Main Viewfinder or Captured Media Preview */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-4 overflow-hidden relative">
        {capturedFile && capturedUrl ? (
          <div className="relative max-w-2xl max-h-full w-full h-full flex items-center justify-center">
            {isCapturedVideo ? (
              <video
                src={capturedUrl}
                controls
                autoPlay
                playsInline
                className={`max-w-full max-h-full rounded-2xl border border-white/15 bg-black object-contain ${isSpoiler ? "blur-xl" : ""}`}
              />
            ) : (
              <img
                src={capturedUrl}
                alt="Captured preview"
                className={`max-w-full max-h-full rounded-2xl border border-white/15 bg-black object-contain ${isSpoiler ? "blur-xl" : ""}`}
              />
            )}
          </div>
        ) : cameraError ? (
          <div className="max-w-sm w-full rounded-2xl border border-white/15 bg-[#0a0a0a] p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 mx-auto flex items-center justify-center">
              <Camera className="w-6 h-6 text-white" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">Camera Unavailable</p>
              <p className="text-xs text-neutral-400 leading-relaxed">{cameraError}</p>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => void startCamera()}
                className="w-full h-10 rounded-xl bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors"
              >
                Retry Live Camera
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => photoFallbackInputRef.current?.click()}
                  className="h-10 rounded-xl border border-white/15 text-xs font-medium text-white hover:bg-white/10 transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Take Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => videoFallbackInputRef.current?.click()}
                  className="h-10 rounded-xl border border-white/15 text-xs font-medium text-white hover:bg-white/10 transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Record Video</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="w-full h-9 rounded-xl text-xs font-medium text-neutral-300 hover:text-white hover:bg-white/10 transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Choose from Device Gallery</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="relative w-full max-w-2xl h-full max-h-[72vh] rounded-2xl overflow-hidden border border-white/15 bg-[#050505] flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${facingMode === "user" ? "-scale-x-100" : ""}`}
            />
            {!cameraReady && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/70">
                <p className="text-xs text-neutral-400">Starting camera...</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="shrink-0 border-t border-white/10 bg-[#050505] px-4 py-4">
        {capturedFile ? (
          <div className="max-w-2xl mx-auto space-y-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsSpoiler((s) => !s)}
                className={`h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
                  isSpoiler
                    ? "bg-white text-black border-white"
                    : "bg-white/5 text-neutral-300 border-white/15 hover:text-white"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Spoiler</span>
              </button>
              <button
                type="button"
                onClick={() => setIsViewOnce((v) => !v)}
                className={`h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
                  isViewOnce
                    ? "bg-white text-black border-white"
                    : "bg-white/5 text-neutral-300 border-white/15 hover:text-white"
                }`}
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>View once</span>
              </button>
              <button
                type="button"
                onClick={() => clearCaptured()}
                className="ml-auto h-8 px-3 rounded-full text-xs font-medium text-neutral-300 hover:text-white border border-white/15 hover:bg-white/10 inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retake</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSendCaptured();
                  }
                }}
                placeholder="Add a caption..."
                className="flex-1 h-11 px-4 rounded-full bg-black border border-white/15 text-sm text-white placeholder:text-neutral-500 focus:border-white outline-none transition-colors"
              />
              <button
                type="button"
                data-testid="camera-send-btn"
                onClick={handleSendCaptured}
                className="h-11 px-5 rounded-full bg-white text-black text-sm font-semibold hover:bg-neutral-200 transition-colors inline-flex items-center gap-2 shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-md mx-auto flex flex-col items-center gap-4">
            {/* Photo / Video Mode Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-black border border-white/15">
              <button
                type="button"
                disabled={isRecordingVideo}
                onClick={() => setMode("photo")}
                className={`h-8 px-4 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  mode === "photo" ? "bg-white text-black" : "text-neutral-400 hover:text-white"
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Photo</span>
              </button>
              <button
                type="button"
                disabled={isRecordingVideo}
                onClick={() => setMode("video")}
                className={`h-8 px-4 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  mode === "video" ? "bg-white text-black" : "text-neutral-400 hover:text-white"
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Video</span>
              </button>
            </div>

            {/* Shutter / Record Row with Quick Gallery Upload */}
            <div className="w-full flex items-center justify-center gap-8">
              <button
                type="button"
                disabled={isRecordingVideo}
                onClick={() => galleryInputRef.current?.click()}
                aria-label="Choose from gallery"
                title="Choose from gallery"
                className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 flex items-center justify-center transition-colors"
              >
                <Upload className="w-4 h-4 text-white" />
              </button>

              {mode === "photo" ? (
                <button
                  type="button"
                  data-testid="camera-shutter-btn"
                  disabled={!cameraReady}
                  onClick={handleCapturePhoto}
                  aria-label="Take photo"
                  className="w-16 h-16 rounded-full border-4 border-white/80 p-1 flex items-center justify-center hover:scale-105 active:scale-95 disabled:opacity-40 transition-transform"
                >
                  <span className="w-full h-full rounded-full bg-white block" />
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="camera-record-btn"
                  disabled={!cameraReady}
                  onClick={handleToggleVideoRecord}
                  aria-label={isRecordingVideo ? "Stop recording video" : "Start recording video"}
                  className="w-16 h-16 rounded-full border-4 border-white/80 p-1 flex items-center justify-center hover:scale-105 active:scale-95 disabled:opacity-40 transition-transform"
                >
                  {isRecordingVideo ? (
                    <Square className="w-6 h-6 fill-red-500 text-red-500" />
                  ) : (
                    <span className="w-full h-full rounded-full bg-red-500 block" />
                  )}
                </button>
              )}

              <button
                type="button"
                disabled={isRecordingVideo}
                onClick={() => setFacingMode((f) => (f === "environment" ? "user" : "environment"))}
                aria-label="Flip camera"
                title="Flip camera"
                className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 flex items-center justify-center transition-colors"
              >
                <RefreshCw className="w-4 h-4 text-white" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Hidden Device Capture & Gallery Inputs */}
      <input
        ref={photoFallbackInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFallbackFilePick}
        className="hidden"
      />
      <input
        ref={videoFallbackInputRef}
        type="file"
        accept="video/*"
        capture="environment"
        onChange={handleFallbackFilePick}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={handleFallbackFilePick}
        className="hidden"
      />
    </div>
  );
};
