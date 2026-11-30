import React from 'react';
import { STUDENT_PHOTOS } from '../data/studentPhotos';
import { getInitials } from '../utils/grades';

interface StudentAvatarProps {
  matricula: number | string;
  nome: string;
  turma: string;
  size?: 'sm' | 'lg';
  onZoom?: (info: { matricula: string; nome: string; turma: string; src: string }) => void;
}

export const StudentAvatar: React.FC<StudentAvatarProps> = ({
  matricula,
  nome,
  turma,
  size = 'sm',
  onZoom,
}) => {
  const matKey = String(matricula);
  const src = STUDENT_PHOTOS[matKey];
  const dims = size === 'lg' ? 'w-11 h-11 text-sm' : 'w-8 h-8 text-[11px]';

  if (src) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onZoom?.({ matricula: matKey, nome, turma, src });
        }}
        title={`Ampliar foto de ${nome}`}
        aria-label={`Ampliar foto de ${nome}`}
        className={`${dims} rounded-full overflow-hidden border-2 border-[#C8DCD1] bg-[#ECF5F0] shrink-0 transition-transform hover:scale-105 hover:border-[#E85A26] focus:outline-none focus:ring-2 focus:ring-[#E85A26] cursor-zoom-in p-0`}
      >
        <img src={src} alt={`Foto de ${nome}`} className="w-full h-full object-cover object-top" />
      </button>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${dims} rounded-full border-2 border-[#C8DCD1] bg-gradient-to-br from-[#ECF5F0] to-[#D4E7DC] text-[#124C2F] font-extrabold inline-flex items-center justify-center shrink-0 select-none`}
    >
      {getInitials(nome)}
    </span>
  );
};
