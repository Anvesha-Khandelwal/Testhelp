import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth.jsx';
import {
  Button, Card, Modal, Field, inputCls, Badge, StatusPill, Empty, Loading, Alert,
  useToast, ConfirmDialog, Icons
} from '../ui.jsx';

export default function QuestionPaperPanel({ test = null, classes = [], tests = [], defaultSubject = '' }) {
  const { isAdmin, can, user } = useAuth();
  const toast = useToast();
  const canCreate = isAdmin || can('can_create_tests');

  const [papers, setPapers] = useState([]);
  const [prevData, setPrevData] = useState({ questions: [], recent_sources: [] });
  const [loading, setLoading] = useState(true);
  const [prevLoading, setPrevLoading] = useState(false);

  // Filters
  const [searchQ, setSearchQ] = useState('');
  const [subjectFilter, setSubjectFilter] = useState(test?.subject || defaultSubject || '');
  const [prevSearch, setPrevSearch] = useState('');

  // Modals
  const [uploadOpen, setUploadOpen] = useState(false);
  const [viewing, setViewing] = useState(null); // paper id
  const [deleting, setDeleting] = useState(null);

  const loadPapers = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      if (test?.id) p.set('test_id', test.id);
      if (searchQ) p.set('q', searchQ);
      if (!test?.id && subjectFilter) p.set('subject', subjectFilter);
      const d = await api.get('/question-papers?' + p.toString());
      setPapers(d.papers || []);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [test?.id, searchQ, subjectFilter]);

  const loadPreviousQuestions = useCallback(async () => {
    setPrevLoading(true);
    try {
      const p = new URLSearchParams();
      const subj = test?.subject || subjectFilter;
      if (subj) p.set('subject', subj);
      if (test?.id) p.set('exclude_test_id', test.id);
      if (prevSearch) p.set('q', prevSearch);
      const d = await api.get('/question-papers/questions?' + p.toString());
      setPrevData(d);
    } catch {
      // ignore
    } finally {
      setPrevLoading(false);
    }
  }, [test?.id, test?.subject, subjectFilter, prevSearch]);

  useEffect(() => {
    const t = setTimeout(loadPapers, 200);
    return () => clearTimeout(t);
  }, [loadPapers]);

  useEffect(() => {
    const t = setTimeout(loadPreviousQuestions, 250);
    return () => clearTimeout(t);
  }, [loadPreviousQuestions]);

  const refreshAll = () => {
    loadPapers();
    loadPreviousQuestions();
  };

  return (
    <div className="space-y-5">
      {/* Top action banner */}
      <Card
        title={test ? `Question Paper — ${test.name}` : 'Question Papers & Repeat Checker'}
        subtitle={test
          ? `Upload the question paper for ${test.subject} and check for questions repeated from earlier tests`
          : 'Upload past or upcoming question papers and automatically detect questions that already came in previous tests'}
        actions={canCreate && (
          <Button size="sm" onClick={() => setUploadOpen(true)}>
            {Icons.upload('w-4 h-4')} Upload / Check Paper
          </Button>
        )}
      >
        {!test && (
          <div className="flex flex-wrap gap-2.5 mb-4">
            <div className="relative flex-1 min-w-[200px]">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">{Icons.search('w-4 h-4')}</span>
              <input className={inputCls + ' pl-10'} placeholder="Search papers or questions…"
                value={searchQ} onChange={e => setSearchQ(e.target.value)} />
            </div>
            <input className={inputCls + ' sm:w-48'} placeholder="Filter subject…"
              value={subjectFilter} onChange={e => setSubjectFilter(e.target.value)} />
          </div>
        )}

        {loading ? <Loading text="Loading question papers…" /> : (
          papers.length === 0 ? (
            <Empty
              title="No question papers uploaded yet"
              message={test
                ? `Upload a PDF, Word doc, Excel/CSV, image, or paste questions for ${test.name}.`
                : 'Upload a question paper to build your question archive and detect repeat questions.'}
              action={canCreate && (
                <Button size="sm" onClick={() => setUploadOpen(true)}>
                  {Icons.upload('w-4 h-4')} Upload Question Paper
                </Button>
              )}
            />
          ) : (
            <div className="grid sm:grid-cols-2 gap-3.5">
              {papers.map(p => (
                <div key={p.id} className="border border-slate-200 rounded-2xl p-4 bg-slate-50/40 hover:bg-white hover:border-brand-200 transition-all flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="font-semibold text-slate-800 text-sm truncate">{p.title}</h4>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          <Badge color="blue">{p.subject}</Badge>
                          {p.test_code && (
                            <Link to={`/tests/${p.test_id}`} className="text-xs font-mono bg-slate-100 hover:bg-brand-50 text-slate-600 hover:text-brand-700 px-2 py-0.5 rounded-md">
                              {p.test_code}
                            </Link>
                          )}
                          {p.class_name && (
                            <Badge color="violet">{p.class_name}{p.section ? ` (${p.section})` : ''}</Badge>
                          )}
                        </div>
                      </div>
                      <span className="text-xs text-slate-400 whitespace-nowrap">{p.paper_date}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-slate-500">
                      {p.has_file ? (
                        <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                          {Icons.document('w-3.5 h-3.5 text-brand-500')}
                          <span className="truncate max-w-[160px]">{p.file_name}</span>
                          <span className="text-slate-400">({Math.max(1, Math.round((p.file_size || 0) / 1024))} KB)</span>
                        </span>
                      ) : (
                        <span className="text-slate-400">Text-only paper</span>
                      )}
                      <span className="font-medium text-brand-700 bg-brand-50 px-2 py-0.5 rounded-full">
                        {p.question_count || 0} question{p.question_count === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-100">
                    <Button size="sm" variant="secondary" onClick={() => setViewing(p.id)}>
                      {Icons.eye('w-3.5 h-3.5')} View & Repeat Check
                    </Button>
                    {p.has_file ? (
                      <a href={`/api/question-papers/${p.id}/file?download=1`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50">
                        {Icons.download('w-3.5 h-3.5')} File
                      </a>
                    ) : null}
                    {(isAdmin || (canCreate && p.uploaded_by === user?.id)) && (
                      <button onClick={() => setDeleting(p)} className="ml-auto text-red-500 hover:bg-red-50 p-1.5 rounded-lg" title="Delete paper">
                        {Icons.trash('w-4 h-4')}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </Card>

      {/* Previous test questions reference */}
      <Card
        title={test ? `Questions Already Asked in Previous ${test.subject} Tests` : 'Previous Test Questions Reference'}
        subtitle="Keep these in mind so you don't accidentally repeat questions from recent tests"
        actions={
          <div className="relative w-full sm:w-64">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">{Icons.search('w-3.5 h-3.5')}</span>
            <input className={inputCls + ' pl-9 !py-1.5 !min-h-[36px] text-xs'}
              placeholder="Search past questions…"
              value={prevSearch} onChange={e => setPrevSearch(e.target.value)} />
          </div>
        }
      >
        {prevData.recent_sources?.length > 0 && (
          <div className="mb-4">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Recent Papers / Tests</div>
            <div className="flex flex-wrap gap-2">
              {prevData.recent_sources.map((src, i) => (
                <div key={i} className="inline-flex items-center gap-2 text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
                  {src.test_code && <span className="font-mono text-brand-600 font-semibold">{src.test_code}</span>}
                  <span className="font-medium text-slate-700">{src.title}</span>
                  <span className="text-slate-400">· {src.date}</span>
                  <span className="bg-white border border-slate-200 px-1.5 py-0.5 rounded-md text-slate-600 font-medium">{src.question_count} Qs</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {prevLoading ? <Loading text="Loading previous questions…" /> : (
          prevData.questions?.length === 0 ? (
            <Empty
              title="No previous questions recorded yet"
              message="Once question papers are uploaded with questions, they appear here so you can avoid repeating them in future tests."
            />
          ) : (
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {prevData.questions.map(q => (
                <div key={q.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-white transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md">{q.question_no || 'Q'}</span>
                      <Badge color="blue">{q.subject}</Badge>
                      {q.test_name ? (
                        <Link to={`/tests/${q.test_id}`} className="text-xs font-medium text-slate-600 hover:text-brand-600">
                          {q.test_code ? `${q.test_code} · ` : ''}{q.test_name}
                        </Link>
                      ) : q.paper_title ? (
                        <span className="text-xs font-medium text-slate-600">{q.paper_title}</span>
                      ) : null}
                      {q.class_name && <span className="text-xs text-slate-400">· {q.class_name}{q.section ? ` (${q.section})` : ''}</span>}
                    </div>
                    <span className="text-[11px] text-slate-400">{q.test_date || q.paper_date || q.asked_date}</span>
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed">{q.question_text}</p>
                </div>
              ))}
            </div>
          )
        )}
      </Card>

      {/* Upload + Live Repeat Check Modal */}
      <UploadPaperModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        test={test}
        classes={classes}
        tests={tests}
        onSaved={() => { setUploadOpen(false); refreshAll(); toast.success('Question paper saved to database'); }}
      />

      {/* View Paper + Repeat Breakdown Modal */}
      <ViewPaperModal
        paperId={viewing}
        onClose={() => setViewing(null)}
        canEdit={canCreate}
        onUpdated={() => { refreshAll(); }}
      />

      <ConfirmDialog
        open={!!deleting}
        danger
        title="Delete Question Paper"
        message={`Delete "${deleting?.title}"? Its uploaded file and extracted questions will be removed.`}
        confirmLabel="Delete Paper"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          try {
            await api.del(`/question-papers/${deleting.id}`);
            toast.success('Question paper deleted');
            refreshAll();
          } catch (e) { toast.error(e.message); }
          setDeleting(null);
        }}
      />
    </div>
  );
}

function UploadPaperModal({ open, onClose, test, classes, tests, onSaved }) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [testId, setTestId] = useState('');
  const [classId, setClassId] = useState('');
  const [paperDate, setPaperDate] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState(null);
  const [rawText, setRawText] = useState('');
  const [checkResult, setCheckResult] = useState(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [noTextFromFile, setNoTextFromFile] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(test ? `${test.name} — Question Paper` : '');
    setSubject(test?.subject || '');
    setTestId(test?.id ? String(test.id) : '');
    setClassId(test?.classes?.length === 1 ? String(test.classes[0].id) : '');
    setPaperDate(test?.test_date || new Date().toISOString().slice(0, 10));
    setNotes('');
    setFile(null);
    setRawText('');
    setCheckResult(null);
    setError('');
    setNoTextFromFile(false);
  }, [open, test]);

  const runCheck = async (selectedFile = file, textOverride = rawText, subjOverride = subject) => {
    setChecking(true);
    setError('');
    setNoTextFromFile(false);
    try {
      const fd = new FormData();
      if (selectedFile) fd.append('file', selectedFile);
      if (textOverride) fd.append('raw_text', textOverride);
      if (subjOverride) fd.append('subject', subjOverride);
      if (testId) fd.append('exclude_test_id', testId);
      const d = await api.upload('/question-papers/parse-and-check', fd);
      if (selectedFile && !textOverride && d.extracted_text) {
        setRawText(d.extracted_text);
      } else if (selectedFile && !d.file_parsed && !textOverride) {
        setNoTextFromFile(true);
      }
      setCheckResult(d);
    } catch (e) {
      setError(e.message);
    } finally {
      setChecking(false);
    }
  };

  const onFilePick = f => {
    setFile(f || null);
    if (!f) return;
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, ''));
    // Automatically extract & check against previous tests immediately on pick!
    runCheck(f, '', subject);
  };

  const save = async () => {
    if (!title.trim() || !subject.trim()) {
      setError('Title and subject are required');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const fd = new FormData();
      if (file) fd.append('file', file);
      fd.append('title', title.trim());
      fd.append('subject', subject.trim());
      if (testId) fd.append('test_id', testId);
      if (classId) fd.append('class_id', classId);
      fd.append('paper_date', paperDate || new Date().toISOString().slice(0, 10));
      fd.append('notes', notes);
      fd.append('extracted_text', rawText);
      await api.upload('/question-papers', fd);
      onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title="Upload Question Paper & Check Previous Tests"
      subtitle="Upload a file or paste questions to automatically detect repeats from earlier tests"
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="secondary" loading={checking} onClick={() => runCheck(file, rawText, subject)} disabled={!file && !rawText.trim()}>
          {Icons.search('w-4 h-4')} Check Repeats
        </Button>
        <Button loading={saving} onClick={save}>Save Question Paper</Button>
      </>}
    >
      <div className="space-y-4">
        {error && <Alert>{error}</Alert>}

        <div className="grid sm:grid-cols-2 gap-3.5">
          <Field label="Paper Title" required>
            <input className={inputCls} placeholder="e.g. Unit Test 2 Question Paper" value={title} onChange={e => setTitle(e.target.value)} />
          </Field>
          <Field label="Subject" required>
            <input className={inputCls} placeholder="e.g. Mathematics" value={subject} onChange={e => setSubject(e.target.value)} />
          </Field>
          {!test && (
            <Field label="Link to Test (optional)">
              <select className={inputCls} value={testId} onChange={e => {
                setTestId(e.target.value);
                const found = tests.find(t => String(t.id) === e.target.value);
                if (found) {
                  if (!subject) setSubject(found.subject);
                  if (!title) setTitle(`${found.name} — Question Paper`);
                  setPaperDate(found.test_date);
                }
              }}>
                <option value="">— Standalone / Past Paper —</option>
                {tests.map(t => <option key={t.id} value={t.id}>{t.test_code} · {t.name} ({t.subject})</option>)}
              </select>
            </Field>
          )}
          <Field label="Class (optional)">
            <select className={inputCls} value={classId} onChange={e => setClassId(e.target.value)}>
              <option value="">— All / General —</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}{c.section ? ` (${c.section})` : ''}</option>)}
            </select>
          </Field>
          <Field label="Paper Date">
            <input type="date" className={inputCls} value={paperDate} onChange={e => setPaperDate(e.target.value)} />
          </Field>
        </div>

        {/* File Dropzone */}
        <Field label="Question Paper File (optional)" hint="Supports PDF, Word (.docx/.doc), Text (.txt/.csv), Excel (.xlsx), or Images (.png/.jpg) up to 15 MB">
          <div
            className={`border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer transition-colors ${file ? 'border-brand-400 bg-brand-50/70' : 'border-slate-200 hover:border-brand-300 bg-slate-50/50'}`}
            onClick={() => document.getElementById('qp-file-input').click()}
          >
            <input id="qp-file-input" type="file"
              accept=".pdf,.docx,.doc,.txt,.csv,.xlsx,.xls,.rtf,.png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={e => onFilePick(e.target.files?.[0])} />
            {file ? (
              <div>
                <div className="text-sm font-semibold text-brand-700 break-all">{file.name}</div>
                <div className="text-xs text-slate-500 mt-1">{Math.max(1, Math.round(file.size / 1024))} KB · Tap to replace file</div>
              </div>
            ) : (
              <div className="text-slate-500 text-sm">
                {Icons.upload('w-6 h-6 mx-auto mb-1.5 text-slate-400')}
                Tap to choose a question paper file
              </div>
            )}
          </div>
        </Field>

        {noTextFromFile && (
          <Alert type="warn">
            Could not auto-extract text from this file (it may be a scanned PDF or image). The file will still be saved securely — paste or type the questions below to check for repeats from last tests!
          </Alert>
        )}

        {/* Questions text area */}
        <Field label="Questions Text (auto-extracted or paste/type here)" hint="One question per line, or numbered like 1. ... / Q1. ...">
          <textarea className={inputCls + ' font-mono text-xs sm:text-xs'} rows={5}
            placeholder={"1. Define Newton's second law of motion.\n2. Derive the equation for kinetic energy.\n3. Solve x^2 - 5x + 6 = 0."}
            value={rawText}
            onChange={e => setRawText(e.target.value)} />
        </Field>

        {/* Live repeat check results */}
        {checking && <Loading text="Checking questions against previous tests…" />}
        {!checking && checkResult && (
          <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-800">Repeat Check Results ({checkResult.summary?.total || 0} questions)</div>
              <div className="flex flex-wrap gap-1.5">
                <Badge color="red">{checkResult.summary?.exact_repeats || 0} Exact Repeat</Badge>
                <Badge color="amber">{checkResult.summary?.similar_repeats || 0} Similar</Badge>
                <Badge color="green">{checkResult.summary?.fresh || 0} Fresh</Badge>
              </div>
            </div>

            {checkResult.results?.length === 0 ? (
              <p className="text-xs text-slate-500">No individual questions parsed yet. Paste or type numbered questions above and click "Check Repeats".</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {checkResult.results.map((r, idx) => (
                  <div key={idx} className={`p-3 rounded-xl border text-xs ${
                    r.status === 'exact' ? 'bg-red-50/70 border-red-200'
                    : r.status === 'similar' ? 'bg-amber-50/70 border-amber-200'
                    : 'bg-white border-slate-200'
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-medium text-slate-800">
                        <span className="font-bold mr-1.5">{r.question_no}:</span>{r.question_text}
                      </div>
                      <StatusPill value={r.status} />
                    </div>
                    {r.matches?.length > 0 && (
                      <div className="mt-2 pl-2.5 border-l-2 border-amber-400 space-y-1">
                        {r.matches.map((m, mi) => (
                          <div key={mi} className="text-[11px] text-slate-600">
                            <span className="font-semibold text-slate-800">{m.similarity}% match</span> — Already asked in{' '}
                            <span className="font-semibold">{m.test_name || m.paper_title || 'Previous Test'}</span>
                            {m.test_code ? ` (${m.test_code})` : ''} on <span className="font-medium">{m.asked_date}</span>:
                            <div className="italic text-slate-500 mt-0.5">"{m.question_text}"</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <Field label="Notes (optional)">
          <input className={inputCls} placeholder="Syllabus covered, set A/B, instructions…" value={notes} onChange={e => setNotes(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function ViewPaperModal({ paperId, onClose, canEdit, onUpdated }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [editingText, setEditingText] = useState(false);
  const [rawText, setRawText] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    if (!paperId) return;
    setLoading(true);
    api.get(`/question-papers/${paperId}`)
      .then(d => {
        setData(d);
        setRawText(d.paper?.extracted_text || (d.questions || []).map(q => `${q.question_no ? q.question_no + '. ' : ''}${q.question_text}`).join('\n'));
      })
      .catch(e => toast.error(e.message))
      .finally(() => setLoading(false));
  }, [paperId]);

  useEffect(() => {
    setEditingText(false);
    if (paperId) load();
    else setData(null);
  }, [paperId, load]);

  if (!paperId) return null;

  const paper = data?.paper;
  const repeatCheck = data?.repeat_check;
  const isImage = paper?.mime_type?.startsWith('image/');
  const isPdf = paper?.mime_type === 'application/pdf' || paper?.file_name?.toLowerCase().endsWith('.pdf');

  const saveEditedQuestions = async () => {
    setSaving(true);
    try {
      await api.post(`/question-papers/${paperId}/questions`, { raw_text: rawText });
      toast.success('Questions updated & re-checked');
      setEditingText(false);
      load();
      onUpdated?.();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!paperId}
      onClose={onClose}
      wide
      title={paper?.title || 'Question Paper'}
      subtitle={paper ? `${paper.subject} · ${paper.paper_date}${paper.test_code ? ` · ${paper.test_code}` : ''}` : ''}
      footer={<>
        {paper?.has_file ? (
          <a href={`/api/question-papers/${paper.id}/file?download=1`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50">
            {Icons.download('w-4 h-4')} Download File
          </a>
        ) : null}
        <Button onClick={onClose}>Close</Button>
      </>}
    >
      {loading || !data ? <Loading text="Loading question paper…" /> : (
        <div className="space-y-5">
          {/* File preview for PDF & images */}
          {paper.has_file && isImage && (
            <div className="border border-slate-200 rounded-2xl overflow-hidden bg-slate-50 p-2">
              <img src={`/api/question-papers/${paper.id}/file`} alt={paper.title} className="max-h-80 mx-auto rounded-xl object-contain" />
            </div>
          )}
          {paper.has_file && isPdf && (
            <div className="border border-slate-200 rounded-2xl overflow-hidden bg-slate-50">
              <iframe title={paper.title} src={`/api/question-papers/${paper.id}/file`} className="w-full h-72 sm:h-80" />
            </div>
          )}

          {/* Repeat summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">Repeat Check vs Earlier Tests:</span>
              <Badge color="red">{repeatCheck?.summary?.exact_repeats || 0} Exact</Badge>
              <Badge color="amber">{repeatCheck?.summary?.similar_repeats || 0} Similar</Badge>
              <Badge color="green">{repeatCheck?.summary?.fresh || 0} Fresh</Badge>
            </div>
            {canEdit && (
              <Button size="sm" variant="secondary" onClick={() => setEditingText(e => !e)}>
                {Icons.edit('w-3.5 h-3.5')} {editingText ? 'Cancel Edit' : 'Edit / Add Questions'}
              </Button>
            )}
          </div>

          {editingText ? (
            <div className="space-y-3">
              <Field label="Questions (one per line or numbered 1., Q1.)">
                <textarea className={inputCls + ' font-mono text-xs'} rows={7} value={rawText} onChange={e => setRawText(e.target.value)} />
              </Field>
              <Button size="sm" loading={saving} onClick={saveEditedQuestions}>Save Questions & Re-check</Button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {(!repeatCheck?.results || repeatCheck.results.length === 0) ? (
                <Empty title="No questions indexed for this paper" message="Click 'Edit / Add Questions' above to type or paste the questions from this paper so future tests can check against them." />
              ) : repeatCheck.results.map((r, i) => (
                <div key={i} className={`p-3.5 rounded-xl border ${
                  r.status === 'exact' ? 'bg-red-50/60 border-red-200'
                  : r.status === 'similar' ? 'bg-amber-50/60 border-amber-200'
                  : 'bg-white border-slate-200'
                }`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm text-slate-800">
                      <span className="font-bold text-brand-700 mr-1.5">{r.question_no || `Q${i + 1}`}.</span>
                      {r.question_text}
                    </div>
                    <StatusPill value={r.status} />
                  </div>
                  {r.matches?.length > 0 && (
                    <div className="mt-2 pl-3 border-l-2 border-amber-400 space-y-1">
                      {r.matches.map((m, mi) => (
                        <div key={mi} className="text-xs text-slate-600">
                          <span className="font-semibold text-slate-800">{m.similarity}% match</span> in{' '}
                          <span className="font-semibold">{m.test_name || m.paper_title || 'Earlier Paper'}</span>
                          {m.test_code ? ` (${m.test_code})` : ''} · {m.asked_date}:
                          <div className="italic text-slate-500">"{m.question_text}"</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
