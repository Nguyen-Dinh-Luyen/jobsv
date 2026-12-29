import { api } from '../services/api';

/** PDF mở ở tab mới, DOCX tải về máy */
export async function openCvFile(cvId: string, fileName: string): Promise<void> {
  // Phải mở tab ngay trong lúc bấm, mở sau khi chờ tải xong sẽ bị trình duyệt chặn
  const tab = /\.pdf$/i.test(fileName) ? window.open('', '_blank') : null;
  if (tab) tab.opener = null;

  try {
    const url = URL.createObjectURL(await api.getBlob(`/cv/${cvId}/file`));
    if (tab) {
      tab.location.href = url;
    } else {
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    tab?.close();
    throw err;
  }
}
