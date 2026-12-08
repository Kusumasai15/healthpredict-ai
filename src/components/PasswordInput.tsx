import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface PasswordInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  autoComplete?: string;
  placeholder?: string;
  error?: string;
}

export function PasswordInput({
  id,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  error,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-sm font-medium text-[#342C50] dark:text-slate-300"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full pl-3.5 pr-11 py-2.5 text-sm bg-white dark:bg-slate-900 text-[#342C50] dark:text-slate-100 placeholder:text-[#8C84A0] dark:placeholder:text-slate-500 border border-[#D8D0E8] dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#7661B5] dark:focus:ring-blue-600 focus:border-[#7661B5] dark:focus:border-blue-600"
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          className="absolute inset-y-0 right-0 flex items-center justify-center w-10 text-[#625B73] dark:text-slate-400 hover:text-[#342C50] dark:hover:text-slate-200 rounded-r-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7661B5] dark:focus-visible:ring-blue-600"
        >
          {visible ? (
            <EyeOff className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Eye className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>
      {error && <p className="text-xs text-rose-700 dark:text-rose-400">{error}</p>}
    </div>
  );
}
