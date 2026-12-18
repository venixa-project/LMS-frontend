import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  RefreshCw,
  FileText,
  AlertCircle,
} from 'lucide-react';
// @ts-ignore
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  questionBankMaterialsApi,
  QuestionBankDocumentItem,
  formatFileSize,
} from '../../lib/questionBankMaterialsApi';
import { useTranslation } from 'react-i18next';

interface PdfDocumentViewerModalProps {
  documentItem: QuestionBankDocumentItem | null;
  onClose: () => void;
}

export const PdfDocumentViewerModal: React.FC<PdfDocumentViewerModalProps> = ({
  documentItem,
  onClose,
}) => {
  const { t: _ts } = useTranslation('screens');
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfDocRef = useRef<any>(null);
  const renderTaskRef = useRef<any>(null);

  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [scale, setScale] = useState<number>(1.2);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const renderPage = useCallback(async (pageNum: number, targetScale: number) => {
    if (!pdfDocRef.current || !canvasRef.current) return;
    try {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
      }
      const page = await pdfDocRef.current.getPage(pageNum);
      const viewport = page.getViewport({ scale: targetScale });
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      if (!context) return;

      const outputScale = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;
      const task = page.render({
        canvasContext: context,
        viewport,
        transform,
      });
      renderTaskRef.current = task;
      await task.promise;
    } catch (err: any) {
      if (err?.name !== 'RenderingCancelledException') {
        console.warn('PDF page render warning:', err);
      }
    }
  }, []);

  const loadPdf = useCallback(async () => {
    if (!documentItem) return;
    setIsLoading(true);
    setError(null);
    setNumPages(0);
    setCurrentPage(1);

    try {
      const arrayBuffer = await questionBankMaterialsApi.fetchDocumentBuffer(documentItem.id);
      const pdfjsLib = await import('pdfjs-dist');
      pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
      const pdfDoc = await loadingTask.promise;
      pdfDocRef.current = pdfDoc;
      setNumPages(pdfDoc.numPages);
      setIsLoading(false);
      await renderPage(1, scale);
    } catch (err: any) {
      setIsLoading(false);
      setError(err?.message || 'Unable to load PDF preview. Please retry or download the file.');
    }
  }, [documentItem, renderPage, scale]);

  useEffect(() => {
    if (documentItem) {
      void loadPdf();
    }
    return () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
      }
      if (pdfDocRef.current) {
        try {
          pdfDocRef.current.destroy();
        } catch {}
        pdfDocRef.current = null;
      }
    };
  }, [documentItem?.id]);

  useEffect(() => {
    if (pdfDocRef.current && numPages > 0 && !isLoading) {
      void renderPage(currentPage, scale);
    }
  }, [currentPage, scale, numPages, isLoading, renderPage]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  if (!documentItem) return null;

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {}
  };

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      await questionBankMaterialsApi.downloadDocument(
        documentItem.id,
        documentItem.originalFileName || `${documentItem.title}.pdf`
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to download PDF file.');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{ zIndex: 1300, background: 'rgba(15, 23, 42, 0.78)', backdropFilter: 'blur(4px)' }}
    >
      <div
        ref={containerRef}
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: isFullscreen ? '100vw' : '94vw',
          maxWidth: isFullscreen ? '100vw' : '1100px',
          height: isFullscreen ? '100vh' : '90vh',
          maxHeight: isFullscreen ? '100vh' : '90vh',
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          borderRadius: isFullscreen ? 0 : '14px',
        }}
      >
        {/* Viewer Top Toolbar */}
        <div
          style={{
            padding: '12px 18px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
            background: 'var(--bg-card)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.12)',
                color: '#ef4444',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <FileText size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: '0.95rem',
                  color: 'var(--text-main)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: '380px',
                }}
              >
                {documentItem.title}
              </div>
              <div className="text-muted text-xs">
                {documentItem.category} {_ts('bull_8d0ebc')} {formatFileSize(documentItem.fileSize)} {_ts('bull_8d0ebc')} {documentItem.originalFileName}
              </div>
            </div>
          </div>

          {/* Page Navigation & Zoom Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {numPages > 0 && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'var(--bg-input)',
                  padding: '4px 8px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  style={{ padding: '2px 6px' }}
                  title={_ts('previous_page_16ded2')}
                >
                  <ChevronLeft size={15} />
                </button>
                <span style={{ fontSize: '0.78rem', fontWeight: 600, minWidth: '72px', textAlign: 'center' }}>
                  {_ts('page_193cfc')} {currentPage} / {numPages}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={currentPage >= numPages}
                  onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                  style={{ padding: '2px 6px' }}
                  title={_ts('next_page_374bea')}
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            )}

            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                background: 'var(--bg-input)',
                padding: '4px 8px',
                borderRadius: '8px',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.2).toFixed(2))))}
                style={{ padding: '2px 6px' }}
                title={_ts('zoom_out_52ebc2')}
              >
                <ZoomOut size={15} />
              </button>
              <span style={{ fontSize: '0.78rem', fontWeight: 600, minWidth: '44px', textAlign: 'center' }}>
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.2).toFixed(2))))}
                style={{ padding: '2px 6px' }}
                title={_ts('zoom_in_7b9115')}
              >
                <ZoomIn size={15} />
              </button>
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleToggleFullscreen}
              title={isFullscreen ? _ts('exit_fullscreen_b5607f') : _ts('fullscreen_0829ea')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleDownload}
              disabled={isDownloading}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Download size={14} />
              {isDownloading ? 'Downloading...' : _ts('download_pdf_260729')}
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClose}
              aria-label={_ts('close_preview_79ea73')}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div
          style={{
            flex: 1,
            overflow: 'auto',
            background: '#1e293b',
            display: 'flex',
            justifyContent: 'center',
            alignItems: isLoading || error ? 'center' : 'flex-start',
            padding: '20px',
          }}
        >
          {isLoading ? (
            <div style={{ textAlign: 'center', color: '#e2e8f0' }}>
              <RefreshCw size={28} className="spin" style={{ marginBottom: '10px' }} />
              <div style={{ fontWeight: 600 }}>{_ts('loading_pdf_document_07e7fb')}</div>
            </div>
          ) : error ? (
            <div
              style={{
                background: 'var(--bg-card)',
                borderRadius: '12px',
                padding: '24px',
                maxWidth: '420px',
                textAlign: 'center',
                border: '1px solid rgba(239, 68, 68, 0.35)',
              }}
            >
              <AlertCircle size={32} color="#ef4444" style={{ marginBottom: '10px' }} />
              <div style={{ fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
                {_ts('preview_unavailable_028c67')}
              </div>
              <p className="text-secondary text-xs" style={{ marginBottom: '16px' }}>
                {error}
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '10px' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadPdf()}>
                  <RefreshCw size={13} /> {_ts('retry_6327b4')}
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleDownload}>
                  <Download size={13} /> {_ts('download_pdf_260729')}
                </button>
              </div>
            </div>
          ) : (
            <canvas
              ref={canvasRef}
              style={{
                background: '#ffffff',
                borderRadius: '6px',
                boxShadow: '0 14px 38px rgba(0, 0, 0, 0.45)',
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};
