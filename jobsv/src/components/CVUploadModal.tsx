import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, UploadCloud, FileText, CheckCircle2, AlertCircle, Loader2, ArrowRight, MapPin, Banknote, Star } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { cvService, type CVItem, type RecommendedJob } from '../services/cvService';
import { ApiError } from '../services/api';
import MatchScore from './ui/MatchScore';
import Button from './ui/Button';
import { formatDate, formatFileSize } from '../utils/format';

interface CVUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (cv: CVItem, jobs: RecommendedJob[]) => void;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

/** % phù hợp từ API (ML trả match_percent, nhánh khác có thể chỉ có similarity_score) */
function matchPercentOf(job: RecommendedJob): number | undefined {
  if (typeof job.match_percent === 'number') return job.match_percent;
  if (typeof job.similarity_score === 'number') return Math.round(job.similarity_score * 100);
  return undefined;
}

function notParsedMessage(cv: CVItem): string {
  return cv.status === 'error'
    ? 'Không phân tích được CV. File có thể là ảnh scan, bị bảo vệ, hoặc dịch vụ phân tích chưa chạy. Bạn có thể bấm "Phân tích lại" trong trang Hồ sơ.'
    : 'CV vẫn đang được phân tích. Vui lòng xem lại sau ít phút trong trang Hồ sơ.';
}

export default function CVUploadModal({ isOpen, onClose, onSuccess }: CVUploadModalProps) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'upload' | 'existing'>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Existing CVs
  const [existingCVs, setExistingCVs] = useState<CVItem[]>([]);
  const [loadingExisting, setLoadingExisting] = useState(false);

  // Process state
  const [analyzing, setAnalyzing] = useState(false);
  const [stepText, setStepText] = useState('');
  const [uploadedCV, setUploadedCV] = useState<CVItem | null>(null);
  const [recommendedJobs, setRecommendedJobs] = useState<RecommendedJob[]>([]);
  const [isCompleted, setIsCompleted] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch existing CVs if authenticated.
  // Không được phụ thuộc vào `file`: nếu không, mỗi lần chọn file callback đổi identity,
  // effect bên dưới chạy lại và gọi setFile(null) → file vừa chọn bị xóa.
  const loadExistingCVs = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingExisting(true);
    try {
      const cvs = await cvService.getMyCVs();
      setExistingCVs(cvs);
      // Chỉ được gọi lúc mở modal (file luôn null) nên chuyển sang tab "CV đã có" là an toàn
      setActiveTab(cvs.length > 0 ? 'existing' : 'upload');
    } catch {
      // ignore
    } finally {
      setLoadingExisting(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setIsCompleted(false);
      setRecommendedJobs([]);
      setUploadedCV(null);
      setFile(null);
      loadExistingCVs();
    }
  }, [isOpen, loadExistingCVs]);

  // Đóng bằng phím Escape (trừ khi đang xử lý)
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !analyzing) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, analyzing, onClose]);

  if (!isOpen) return null;

  // Handle Drag & Drop
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const validateAndSetFile = (selectedFile: File) => {
    setError(null);
    const isValidExt = /\.(pdf|docx)$/i.test(selectedFile.name);
    const isValidMime = ALLOWED_TYPES.includes(selectedFile.type) || isValidExt;

    if (/\.doc$/i.test(selectedFile.name)) {
      setError('File .doc (Word 97-2003) chưa được hỗ trợ. Vui lòng lưu lại dưới dạng .docx hoặc PDF.');
      return;
    }
    if (!isValidMime) {
      setError('Hệ thống chỉ hỗ trợ file định dạng PDF hoặc Word (.docx).');
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setError('Kích thước file vượt quá giới hạn cho phép (Tối đa 10MB).');
      return;
    }

    setFile(selectedFile);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  // Upload and get recommendations
  const handleUploadAndAnalyze = async () => {
    if (!file) return;

    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    setAnalyzing(true);
    setError(null);

    try {
      setStepText('Đang tải CV lên hệ thống…');
      const cv = await cvService.uploadCV(file);
      setUploadedCV(cv);

      setStepText('Đang đọc và phân tích nội dung CV…');
      // ML service xử lý bất đồng bộ — chờ CV được parse + embed xong rồi mới lấy gợi ý
      const processed = await cvService.waitUntilProcessed(cv.id);
      setUploadedCV(processed);
      if (processed.status !== 'parsed') {
        setError(notParsedMessage(processed));
        return;
      }

      setStepText('Đang tìm các việc làm phù hợp…');
      const recsRes = await cvService.getRecommendations(cv.id, 8);
      const jobs = recsRes.data || [];

      setRecommendedJobs(jobs);
      setIsCompleted(true);
      onSuccess?.(processed, jobs);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Có lỗi xảy ra khi xử lý CV. Vui lòng thử lại!');
      }
    } finally {
      setAnalyzing(false);
    }
  };

  // Analyze an existing CV
  const handleAnalyzeExisting = async (cv: CVItem) => {
    setAnalyzing(true);
    setError(null);
    setUploadedCV(cv);

    try {
      let current = cv;
      if (cv.status !== 'parsed' && cv.status !== 'error') {
        setStepText('CV đang được phân tích, vui lòng chờ trong giây lát…');
        current = await cvService.waitUntilProcessed(cv.id);
        setUploadedCV(current);
      }
      if (current.status !== 'parsed') {
        setError(notParsedMessage(current));
        return;
      }
      setStepText('Đang tìm các việc làm phù hợp…');
      const recsRes = await cvService.getRecommendations(cv.id, 8);
      const jobs = recsRes.data || [];
      setRecommendedJobs(jobs);
      setIsCompleted(true);
      onSuccess?.(current, jobs);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Không thể lấy gợi ý việc làm cho CV này.');
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const goTo = (path: string) => {
    onClose();
    navigate(path);
  };

  const tabCls = (on: boolean) =>
    `border-b-2 px-1 pb-2.5 text-sm font-semibold transition-colors ${
      on ? 'border-primary-600 text-primary-700' : 'border-transparent text-slate-500 hover:text-slate-800'
    }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-slate-900/50" onClick={() => !analyzing && onClose()} />

      {/* Modal Card */}
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-xl animate-fade-in flex-col overflow-hidden rounded-lg bg-white shadow-soft-lg">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="cv-modal-title" className="text-lg font-bold text-slate-900">
              Tìm việc phù hợp với CV
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">Hệ thống so sánh nội dung CV với các tin tuyển dụng đang mở.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={analyzing}
            className="btn btn-ghost btn-icon -mr-2 -mt-1 h-9 w-9"
            aria-label="Đóng"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {!isAuthenticated ? (
            <div className="py-6 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-50 text-primary-600">
                <FileText size={26} />
              </div>
              <h3 className="mt-4 font-semibold text-slate-900">Đăng nhập để sử dụng tính năng này</h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                Bạn cần có tài khoản để lưu CV và nhận gợi ý việc làm theo CV của mình.
              </p>
              <div className="mt-5 flex justify-center gap-2">
                <Button onClick={() => goTo('/login')}>Đăng nhập</Button>
                <Button variant="secondary" onClick={() => goTo('/register')}>Đăng ký</Button>
              </div>
            </div>
          ) : isCompleted ? (
            /* Kết quả */
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-md border border-emerald-200 bg-emerald-50 p-3.5">
                <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-600" />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold text-slate-900">Đã phân tích xong CV</p>
                  <p className="truncate text-slate-600">
                    {recommendedJobs.length} việc làm phù hợp với <span className="font-medium">{uploadedCV?.file_name}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsCompleted(false);
                    setFile(null);
                    setRecommendedJobs([]);
                  }}
                  className="shrink-0 text-sm font-medium text-primary-600 hover:underline"
                >
                  Chọn CV khác
                </button>
              </div>

              {recommendedJobs.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  <p>Chưa tìm thấy việc làm tương thích với CV này.</p>
                  <button type="button" onClick={() => goTo('/jobs')} className="mt-2 font-medium text-primary-600 hover:underline">
                    Xem tất cả việc làm
                  </button>
                </div>
              ) : (
                <ul className="max-h-96 space-y-2 overflow-y-auto pr-1">
                  {recommendedJobs.map(job => {
                    const percent = matchPercentOf(job);
                    return (
                      <li key={job.id}>
                        <button
                          type="button"
                          onClick={() => goTo(`/jobs/${job.id}`)}
                          className="w-full rounded-md border border-slate-200 p-3.5 text-left transition-colors hover:border-primary-300 hover:bg-slate-50"
                        >
                          <p className="line-clamp-1 font-semibold text-slate-900">{job.title}</p>
                          <p className="text-sm text-slate-500">{job.company || job.company_name}</p>
                          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1"><MapPin size={13} /> {job.location}</span>
                            <span className="inline-flex items-center gap-1 font-medium text-primary-700">
                              <Banknote size={13} /> {job.salary || 'Thỏa thuận'}
                            </span>
                          </div>
                          {percent !== undefined && <MatchScore percent={percent} variant="compact" className="mt-2.5" />}
                          {job.match_reason && <p className="mt-1.5 text-xs text-slate-600">{job.match_reason}</p>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              <Button className="w-full" onClick={() => goTo(uploadedCV ? `/recommendations?cvId=${uploadedCV.id}` : '/recommendations')}>
                Xem đầy đủ danh sách <ArrowRight size={16} />
              </Button>
            </div>
          ) : analyzing ? (
            /* Đang xử lý */
            <div className="py-10 text-center">
              <Loader2 size={36} className="mx-auto animate-spin text-primary-600" />
              <h3 className="mt-4 font-semibold text-slate-900">Đang xử lý CV…</h3>
              <p className="mt-1 text-sm text-slate-600">{stepText}</p>
              <p className="mt-3 text-xs text-slate-400">Lần đầu có thể mất khoảng 10–30 giây do mô hình cần khởi động.</p>
            </div>
          ) : (
            /* Chọn / tải CV */
            <div className="space-y-4">
              {existingCVs.length > 0 && (
                <div className="flex gap-6 border-b border-slate-200">
                  <button type="button" onClick={() => setActiveTab('existing')} className={tabCls(activeTab === 'existing')}>
                    CV đã có ({existingCVs.length})
                  </button>
                  <button type="button" onClick={() => setActiveTab('upload')} className={tabCls(activeTab === 'upload')}>
                    Tải CV mới
                  </button>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {activeTab === 'upload' ? (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="hidden"
                    onChange={handleFileChange}
                  />

                  {!file ? (
                    <div
                      onDragEnter={handleDrag}
                      onDragLeave={handleDrag}
                      onDragOver={handleDrag}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                      className={`cursor-pointer rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
                        dragActive ? 'border-primary-500 bg-primary-50' : 'border-slate-300 hover:border-primary-400 hover:bg-slate-50'
                      }`}
                    >
                      <UploadCloud size={32} className="mx-auto text-primary-600" />
                      <p className="mt-3 text-sm font-medium text-slate-700">
                        Kéo thả file CV vào đây hoặc <span className="text-primary-600 underline">chọn file</span>
                      </p>
                      <p className="mt-1 text-xs text-slate-500">PDF hoặc DOCX, tối đa 10MB</p>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 p-3.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-red-50 text-red-600">
                          <FileText size={20} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{file.name}</p>
                          <p className="text-xs text-slate-500">{formatFileSize(file.size)}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFile(null)}
                        className="btn btn-ghost btn-icon h-8 w-8"
                        aria-label="Bỏ chọn file"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  )}

                  <Button size="lg" className="mt-4 w-full" onClick={handleUploadAndAnalyze} disabled={!file}>
                    Tải lên và tìm việc phù hợp
                  </Button>
                </div>
              ) : loadingExisting ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  <Loader2 size={22} className="mx-auto mb-2 animate-spin" />
                  Đang tải danh sách CV…
                </div>
              ) : (
                <ul className="space-y-2">
                  {existingCVs.map(cv => (
                    <li key={cv.id} className="flex items-center justify-between gap-3 rounded-md border border-slate-200 p-3.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-red-50 text-red-600">
                          <FileText size={18} />
                        </span>
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
                            <span className="truncate">{cv.file_name}</span>
                            {cv.is_primary && <Star size={13} className="shrink-0 text-amber-500" fill="currentColor" aria-label="CV chính" />}
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatDate(cv.created_at)} · {formatFileSize(cv.file_size)}
                          </p>
                        </div>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => handleAnalyzeExisting(cv)}>
                        Dùng CV này
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
