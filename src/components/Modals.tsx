import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Radio,
  RotateCcw,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  MergedConselhoRecord,
  PendenteRecord,
  SessionBackup,
  TeacherPresence,
} from '../types/council';
import type { GradeEditPayload, StudentEditPayload } from '../hooks/useCouncilSync';
import { calcGap, calcMediaFinal, calcMediaParcial, calcNovaNotaEF, fmt } from '../utils/grades';

const TAB_LABELS: Record<string, string> = {
  alunos: 'Por Aluno',
  disciplinas: 'Por Disciplina',
  matriz: 'Matriz',
  pendentes: 'Pendentes EF',
  removidos: 'Removidos',
};

// ==================== PHOTO ZOOM MODAL ====================

export const PhotoModal: React.FC<{
  info: { matricula: string; nome: string; turma: string; src: string } | null;
  onClose: () => void;
}> = ({ info, onClose }) => {
  useEffect(() => {
    if (!info) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [info, onClose]);

  if (!info) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Foto de ${info.nome}`}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl overflow-hidden max-w-xs w-full shadow-xl border border-[#DCE6DF]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#F4F7F5] aspect-[3/4] max-h-80 overflow-hidden">
          <img
            src={info.src}
            alt={`Foto de ${info.nome}`}
            className="w-full h-full object-cover object-top"
          />
        </div>
        <div className="p-4 text-center">
          <h3 className="text-sm font-extrabold text-[#16261E]">{info.nome}</h3>
          <p className="text-xs text-[#546B5E] mt-0.5">
            {info.turma} • Matrícula {info.matricula}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-3 px-4 py-1.5 rounded-lg bg-[#1B6B42] hover:bg-[#124C2F] text-white text-xs font-bold cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

// ==================== EDIT GRADE MODAL ====================

export const EditGradeModal: React.FC<{
  record: MergedConselhoRecord | null;
  onClose: () => void;
  onSave: (payload: GradeEditPayload) => void;
}> = ({ record, onClose, onSave }) => {
  const [s1, setS1] = useState('0');
  const [s2, setS2] = useState('0');
  const [mp, setMp] = useState('0');
  const [ef, setEf] = useState('0');
  const [faltas, setFaltas] = useState('0');
  const [pres, setPres] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!record) return;
    setS1(record.s1.toFixed(1));
    setS2(record.s2.toFixed(1));
    setMp(record.mp.toFixed(1));
    setEf(record.ef.toFixed(1));
    setFaltas(String(record.faltas));
    setPres(record.pres !== null ? record.pres.toFixed(1) : '');
    setError(null);
  }, [record]);

  if (!record) return null;

  const mpNum = parseFloat(mp);
  const efNum = parseFloat(ef);
  const validPreview = Number.isFinite(mpNum) && Number.isFinite(efNum);
  const prevNec = validPreview ? calcNovaNotaEF(mpNum) : null;
  const prevMf = validPreview ? calcMediaFinal(mpNum, efNum) : null;
  const prevGap = prevMf !== null ? calcGap(prevMf) : null;
  const passed = prevMf !== null && prevMf >= 5.0;

  const handleSemChange = (nextS1: string, nextS2: string) => {
    setS1(nextS1);
    setS2(nextS2);
    const n1 = parseFloat(nextS1);
    const n2 = parseFloat(nextS2);
    if (Number.isFinite(n1) && Number.isFinite(n2)) {
      setMp(calcMediaParcial(n1, n2).toFixed(1));
    }
  };

  const handleSubmit = (alsoRemove: boolean) => {
    const n1 = parseFloat(s1);
    const n2 = parseFloat(s2);
    const nMp = parseFloat(mp);
    const nEf = parseFloat(ef);
    const nFaltas = parseInt(faltas || '0', 10);
    const nPres = pres.trim() === '' ? null : parseFloat(pres);

    if (
      !Number.isFinite(n1) ||
      !Number.isFinite(n2) ||
      !Number.isFinite(nMp) ||
      !Number.isFinite(nEf) ||
      n1 < 0 ||
      n1 > 10 ||
      n2 < 0 ||
      n2 > 10 ||
      nMp < 0 ||
      nMp > 10 ||
      nEf < 0 ||
      nEf > 10
    ) {
      setError('Todas as notas devem estar entre 0,0 e 10,0.');
      return;
    }

    onSave({
      recordId: record.id,
      s1: n1,
      s2: n2,
      mp: nMp,
      ef: nEf,
      faltas: Number.isFinite(nFaltas) ? nFaltas : 0,
      pres: nPres !== null && Number.isFinite(nPres) ? nPres : null,
      alsoRemove,
      removeReason: alsoRemove
        ? `Ajustado p/ MF ${fmt(calcMediaFinal(nMp, nEf))} (≥ 5,0)`
        : undefined,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-grade-title"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-lg w-full shadow-xl border border-[#DCE6DF] border-t-4 border-t-[#1B6B42] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[#E2ECE6] flex items-center justify-between gap-3">
          <div>
            <h2 id="edit-grade-title" className="text-base font-extrabold text-[#124C2F]">
              Editar Notas — {record.disciplina}
            </h2>
            <p className="text-xs text-[#546B5E] mt-0.5">
              {record.nome} ({record.turma})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de edição de notas"
            className="p-1.5 rounded-lg text-[#546B5E] hover:bg-[#F4F7F5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div role="alert" className="rounded-lg bg-[#FEE2E2] text-[#991B1B] px-3 py-2 text-xs font-semibold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="eg-s1" className="block text-xs font-bold text-[#3D5247] mb-1">
                1º Semestre
              </label>
              <input
                id="eg-s1"
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={s1}
                onChange={(e) => handleSemChange(e.target.value, s2)}
                className="w-full px-3 py-2 rounded-lg border border-[#D4E0D8] text-sm font-mono tabular-nums focus:outline-none focus:border-[#1B6B42]"
              />
            </div>
            <div>
              <label htmlFor="eg-s2" className="block text-xs font-bold text-[#3D5247] mb-1">
                2º Semestre
              </label>
              <input
                id="eg-s2"
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={s2}
                onChange={(e) => handleSemChange(s1, e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#D4E0D8] text-sm font-mono tabular-nums focus:outline-none focus:border-[#1B6B42]"
              />
            </div>
            <div>
              <label htmlFor="eg-mp" className="block text-xs font-bold text-[#3D5247] mb-1">
                Média Parcial (antes do EF)
              </label>
              <input
                id="eg-mp"
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={mp}
                onChange={(e) => setMp(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#D4E0D8] text-sm font-mono tabular-nums focus:outline-none focus:border-[#1B6B42]"
              />
            </div>
            <div>
              <label htmlFor="eg-ef" className="block text-xs font-bold text-[#3D5247] mb-1">
                Nota no Exame Final
              </label>
              <input
                id="eg-ef"
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={ef}
                onChange={(e) => setEf(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#D4E0D8] text-sm font-mono tabular-nums focus:outline-none focus:border-[#1B6B42]"
              />
            </div>
            <div>
              <label htmlFor="eg-faltas" className="block text-xs font-bold text-[#3D5247] mb-1">
                Total de Faltas
              </label>
              <input
                id="eg-faltas"
                type="number"
                step="1"
                min="0"
                max="500"
                value={faltas}
                onChange={(e) => setFaltas(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#D4E0D8] text-sm font-mono tabular-nums focus:outline-none focus:border-[#1B6B42]"
              />
            </div>
            <div>
              <label htmlFor="eg-pres" className="block text-xs font-bold text-[#3D5247] mb-1">
                Presença (%)
              </label>
              <input
                id="eg-pres"
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={pres}
                onChange={(e) => setPres(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#D4E0D8] text-sm font-mono tabular-nums focus:outline-none focus:border-[#1B6B42]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 bg-[#F4F9F6] border border-[#DCE6DF] rounded-xl p-3 text-center">
            <div>
              <div className="text-[11px] font-bold text-[#546B5E] uppercase">Precisava no EF</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-[#124C2F] mt-0.5">
                {prevNec !== null ? fmt(prevNec) : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold text-[#546B5E] uppercase">Nova Média Final</div>
              <div
                className={`text-lg font-extrabold font-mono tabular-nums mt-0.5 ${
                  passed ? 'text-[#166534]' : 'text-[#991B1B]'
                }`}
              >
                {prevMf !== null ? fmt(prevMf) : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold text-[#546B5E] uppercase">Déficit p/ 5,0</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-[#334155] mt-0.5">
                {prevGap !== null ? (prevGap > 0 ? `-${fmt(prevGap)}` : '0,0') : '—'}
              </div>
            </div>
          </div>

          {passed && (
            <div className="flex items-start gap-2 rounded-xl bg-[#DCFCE7] border border-[#86EFAC] text-[#166534] px-3.5 py-2.5 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Com essa alteração, a Média Final atingiu ≥ 5,0! Você pode salvar e retirar esta disciplina da relação do Conselho.
              </span>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#F8FBF9] border-t border-[#E2ECE6] flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-[#D4E0D8] bg-white hover:bg-[#F4F7F5] text-xs font-semibold text-[#334155] cursor-pointer"
          >
            Cancelar
          </button>
          {passed && (
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              className="px-3.5 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer"
            >
              Salvar e Tirar do Conselho
            </button>
          )}
          <button
            type="button"
            onClick={() => handleSubmit(false)}
            className="px-4 py-2 rounded-lg bg-[#E85A26] hover:bg-[#C84819] text-white text-xs font-bold cursor-pointer"
          >
            Salvar Alterações
          </button>
        </div>
      </div>
    </div>
  );
};

// ==================== EDIT STUDENT MODAL ====================

export const EditStudentModal: React.FC<{
  record: MergedConselhoRecord | null;
  onClose: () => void;
  onSave: (payload: StudentEditPayload) => void;
  onRequestRemoveStudent: (record: MergedConselhoRecord) => void;
}> = ({ record, onClose, onSave, onRequestRemoveStudent }) => {
  const [nome, setNome] = useState('');
  const [turma, setTurma] = useState('301 - FLN');
  const [pv, setPv] = useState('D');
  const [notaGeral, setNotaGeral] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!record) return;
    setNome(record.nome);
    setTurma(record.turma);
    setPv(record.pv || '—');
    setNotaGeral(record.nota_geral || '');
    setError(null);
  }, [record]);

  if (!record) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) {
      setError('Informe o nome completo do estudante.');
      return;
    }
    onSave({
      matricula: String(record.matricula),
      nome: nome.trim(),
      turma,
      pv,
      nota_geral: notaGeral.trim(),
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-student-title"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl max-w-lg w-full shadow-xl border border-[#DCE6DF] border-t-4 border-t-[#1B6B42] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[#E2ECE6] flex items-center justify-between gap-3">
          <h2 id="edit-student-title" className="text-base font-extrabold text-[#124C2F]">
            Editar Informações do Estudante
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de edição do estudante"
            className="p-1.5 rounded-lg text-[#546B5E] hover:bg-[#F4F7F5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          {error && (
            <div role="alert" className="rounded-lg bg-[#FEE2E2] text-[#991B1B] px-3 py-2 text-xs font-semibold">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="es-nome" className="block text-xs font-bold text-[#3D5247] mb-1">
              Nome Completo
            </label>
            <input
              id="es-nome"
              type="text"
              maxLength={140}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#D4E0D8] text-sm focus:outline-none focus:border-[#1B6B42]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="es-turma" className="block text-xs font-bold text-[#3D5247] mb-1">
                Turma
              </label>
              <select
                id="es-turma"
                value={turma}
                onChange={(e) => setTurma(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#D4E0D8] text-sm bg-white focus:outline-none focus:border-[#1B6B42]"
              >
                <option value="301 - FLN">301 - FLN</option>
                <option value="302 - FLN">302 - FLN</option>
              </select>
            </div>
            <div>
              <label htmlFor="es-pv" className="block text-xs font-bold text-[#3D5247] mb-1">
                Projeto de Vida
              </label>
              <select
                id="es-pv"
                value={pv}
                onChange={(e) => setPv(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#D4E0D8] text-sm bg-white focus:outline-none focus:border-[#1B6B42]"
              >
                <option value="D">D (Desenvolvido)</option>
                <option value="ED">ED (Em Desenv. Avançado)</option>
                <option value="EM">EM (Em Desenvolvimento)</option>
                <option value="—">—</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="es-nota" className="block text-xs font-bold text-[#3D5247] mb-1">
              Observação Geral / Contexto do Conselho (aparece no card do aluno)
            </label>
            <textarea
              id="es-nota"
              rows={3}
              maxLength={600}
              value={notaGeral}
              onChange={(e) => setNotaGeral(e.target.value)}
              placeholder="Ex.: Família ciente, laudo pedagógico, ponto extra aplicado, encaminhamento..."
              className="w-full px-3 py-2 rounded-lg border border-[#D4E0D8] text-sm focus:outline-none focus:border-[#1B6B42]"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 bg-[#F8FBF9] border-t border-[#E2ECE6] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onRequestRemoveStudent(record);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] text-xs font-bold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Tirar Aluno do Conselho
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-[#D4E0D8] bg-white hover:bg-[#F4F7F5] text-xs font-semibold text-[#334155] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#E85A26] hover:bg-[#C84819] text-white text-xs font-bold cursor-pointer"
            >
              Salvar Informações
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

// ==================== LAUNCH EF MODAL ====================

export const LaunchEfModal: React.FC<{
  pend: PendenteRecord | null;
  onClose: () => void;
  onConfirm: (pend: PendenteRecord, ef: number) => void;
}> = ({ pend, onClose, onConfirm }) => {
  const [efStr, setEfStr] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEfStr('');
    setError(null);
  }, [pend]);

  if (!pend) return null;

  const efNum = parseFloat(efStr);
  const validEf = Number.isFinite(efNum) && efNum >= 0 && efNum <= 10;
  const mfPreview = validEf ? calcMediaFinal(pend.mp, efNum) : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validEf) {
      setError('Informe uma nota de Exame Final válida entre 0,0 e 10,0.');
      return;
    }
    onConfirm(pend, efNum);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="launch-ef-title"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl max-w-md w-full shadow-xl border border-[#DCE6DF] border-t-4 border-t-[#E85A26] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[#E2ECE6] flex items-center justify-between gap-3">
          <h2 id="launch-ef-title" className="text-base font-extrabold text-[#124C2F]">
            Lançar Nota de EF — {pend.disciplina}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de lançamento de EF"
            className="p-1.5 rounded-lg text-[#546B5E] hover:bg-[#F4F7F5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-[#546B5E] leading-relaxed">
            <strong className="text-[#16261E]">{pend.nome}</strong> ({pend.turma}) • Precisa de{' '}
            <strong className="text-[#124C2F]">{fmt(pend.nec)}</strong> no Exame Final para aprovação (MF ≥ 5,0).
          </p>

          {error && (
            <div role="alert" className="rounded-lg bg-[#FEE2E2] text-[#991B1B] px-3 py-2 text-xs font-semibold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="le-mp" className="block text-xs font-bold text-[#3D5247] mb-1">
                Média Parcial
              </label>
              <input
                id="le-mp"
                type="text"
                readOnly
                value={fmt(pend.mp)}
                className="w-full px-3 py-2 rounded-lg border border-[#D4E0D8] bg-[#F4F9F6] text-sm font-mono tabular-nums text-[#546B5E]"
              />
            </div>
            <div>
              <label htmlFor="le-ef" className="block text-xs font-bold text-[#3D5247] mb-1">
                Nota Obtida no EF
              </label>
              <input
                id="le-ef"
                type="number"
                step="0.1"
                min="0"
                max="10"
                autoFocus
                placeholder="Ex.: 4.0"
                value={efStr}
                onChange={(e) => {
                  setEfStr(e.target.value);
                  setError(null);
                }}
                className="w-full px-3 py-2 rounded-lg border border-[#D4E0D8] text-sm font-mono tabular-nums focus:outline-none focus:border-[#E85A26]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 bg-[#F4F9F6] border border-[#DCE6DF] rounded-xl p-3 text-center">
            <div>
              <div className="text-[11px] font-bold text-[#546B5E] uppercase">Média Final Calculada</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-[#124C2F] mt-0.5">
                {mfPreview !== null ? fmt(mfPreview) : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold text-[#546B5E] uppercase">Destino</div>
              <div
                className={`text-xs font-extrabold mt-1.5 ${
                  mfPreview === null
                    ? 'text-[#64748B]'
                    : mfPreview >= 5.0
                      ? 'text-[#166534]'
                      : 'text-[#991B1B]'
                }`}
              >
                {mfPreview === null
                  ? '—'
                  : mfPreview >= 5.0
                    ? 'Aprovado (sai das pendências)'
                    : 'Entra no Conselho (< 5,0)'}
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-[#F8FBF9] border-t border-[#E2ECE6] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-[#D4E0D8] bg-white hover:bg-[#F4F7F5] text-xs font-semibold text-[#334155] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#E85A26] hover:bg-[#C84819] text-white text-xs font-bold cursor-pointer"
          >
            Confirmar Lançamento
          </button>
        </div>
      </form>
    </div>
  );
};

// ==================== TEAM SYNC & BACKUP MODAL ====================

export const TeamSyncModal: React.FC<{
  open: boolean;
  isLive: boolean;
  isAdmin: boolean;
  onlineTeachers: TeacherPresence[];
  onClose: () => void;
  onCopyLink: () => void;
  onExportBackup: () => void;
  onImportBackup: (backup: SessionBackup) => void;
  onRequestResetAll: () => void;
  onToast: (msg: string) => void;
}> = ({
  open,
  isLive,
  isAdmin,
  onlineTeachers,
  onClose,
  onCopyLink,
  onExportBackup,
  onImportBackup,
  onRequestResetAll,
  onToast,
}) => {
  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as SessionBackup;
        onImportBackup(parsed);
        onClose();
      } catch {
        onToast('Arquivo JSON inválido.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-sync-title"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-lg w-full shadow-xl border border-[#DCE6DF] border-t-4 border-t-[#E85A26] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[#E2ECE6] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Radio className={`w-4 h-4 ${isLive ? 'text-[#16A34A] animate-live-dot' : 'text-[#D97706]'}`} />
            <h2 id="team-sync-title" className="text-base font-extrabold text-[#124C2F]">
              Sala Colaborativa em Tempo Real
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal da sala colaborativa"
            className="p-1.5 rounded-lg text-[#546B5E] hover:bg-[#F4F7F5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-[#F4F9F6] border border-[#DCE6DF] p-3.5 text-xs text-[#3D5247] leading-relaxed">
            {isLive ? (
              <>
                <strong className="text-[#124C2F]">Conectado ao Firestore em Tempo Real:</strong>{' '}
                Todas as deliberações, notas e observações são sincronizadas instantaneamente entre todos os professores logados nesta página. Cada registro é gravado separadamente, evitando que edições simultâneas se sobrescrevam.
              </>
            ) : (
              <>
                <strong className="text-[#92400E]">Modo Demonstração Local:</strong>{' '}
                Suas alterações ficam salvas apenas neste navegador. Clique em <strong>Conectar Ao Vivo</strong> no topo e faça login com Google para colaborar em tempo real com toda a equipe.
              </>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold text-[#124C2F] uppercase tracking-wider inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                Equipe Conectada Agora ({onlineTeachers.length})
              </span>
              <button
                type="button"
                onClick={onCopyLink}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#ECF5F0] hover:bg-[#1B6B42] text-[#124C2F] hover:text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copiar Link da Sala
              </button>
            </div>

            <ul className="divide-y divide-[#EEF3F0] border border-[#DCE6DF] rounded-xl overflow-hidden max-h-40 overflow-y-auto">
              {onlineTeachers.map((t) => (
                <li
                  key={t.uid}
                  className="px-3.5 py-2 bg-white flex items-center justify-between text-xs"
                >
                  <span className="inline-flex items-center gap-2 font-semibold text-[#16261E]">
                    <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                    {t.displayName}
                  </span>
                  <span className="text-[11px] font-medium text-[#546B5E] bg-[#F4F7F5] px-2 py-0.5 rounded">
                    Aba: {TAB_LABELS[t.activeTab] || t.activeTab}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <hr className="border-[#E2ECE6]" />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#124C2F]">Backup & Sessão (.json):</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D4E0D8] bg-white hover:bg-[#F4F7F5] text-xs font-semibold text-[#16261E] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Salvar Backup
              </button>
              {(!isLive || isAdmin) && (
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D4E0D8] bg-white hover:bg-[#F4F7F5] text-xs font-semibold text-[#16261E] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Carregar Backup
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </label>
              )}
              {(!isLive || isAdmin) && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestResetAll();
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-xs font-bold text-[#B91C1C] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Resetar Tudo
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="px-5 py-3 bg-[#F8FBF9] border-t border-[#E2ECE6] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#1B6B42] hover:bg-[#124C2F] text-white text-xs font-bold cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

// ==================== CONFIRM DIALOG (IFRAME-SAFE) ====================

export const ConfirmDialog: React.FC<{
  state: {
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null;
  onClose: () => void;
}> = ({ state, onClose }) => {
  if (!state) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-md w-full shadow-xl border border-[#DCE6DF] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5">
          <h2 id="confirm-dialog-title" className="text-base font-extrabold text-[#16261E] mb-2">
            {state.title}
          </h2>
          <p className="text-sm text-[#546B5E] leading-relaxed">{state.message}</p>
        </div>
        <div className="px-5 py-3.5 bg-[#F8FBF9] border-t border-[#E2ECE6] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-[#D4E0D8] bg-white hover:bg-[#F4F7F5] text-xs font-semibold text-[#334155] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              state.onConfirm();
              onClose();
            }}
            className={`px-4 py-2 rounded-lg text-white text-xs font-bold cursor-pointer ${
              state.danger
                ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                : 'bg-[#1B6B42] hover:bg-[#124C2F]'
            }`}
          >
            {state.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
