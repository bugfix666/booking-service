import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import Icon from '../Icon';
import { formatPhoneInput, formatPhoneWhileTyping, isValidPhoneInput, phoneCaretPosition } from '../../utils/phone';

type PhoneFieldProps = {
    id: string;
    value: string;
    onChange: (value: string) => void;
    label?: string;
    required?: boolean;
    placeholder?: string;
};

export default function PhoneField({
    id,
    value,
    onChange,
    label = 'Номер телефона',
    required = true,
    placeholder = '+7 (999) 123-45-67',
}: PhoneFieldProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [error, setError] = useState('');

    useEffect(() => {
        inputRef.current?.setCustomValidity(value && !isValidPhoneInput(value) ? 'Укажите полный номер телефона.' : '');
    }, [value]);

    function handleChange(event: ChangeEvent<HTMLInputElement>) {
        const input = event.currentTarget;
        const rawValue = input.value;
        const caret = input.selectionStart ?? rawValue.length;
        const digitsBeforeCaret = rawValue.slice(0, caret).replace(/\D/g, '').length;
        const rawDigits = rawValue.replace(/\D/g, '');
        const formatted = formatPhoneWhileTyping(rawValue);
        const insertedPrefix = formatted.startsWith('+7')
            && !rawValue.trimStart().startsWith('+')
            && !rawDigits.startsWith('7')
            && !rawDigits.startsWith('8');

        input.setCustomValidity(formatted && !isValidPhoneInput(formatted) ? 'Укажите полный номер телефона.' : '');
        if (error) setError(formatted && !isValidPhoneInput(formatted) ? 'Укажите полный номер телефона.' : '');
        onChange(formatted);
        window.requestAnimationFrame(() => {
            const current = inputRef.current;
            if (!current) return;
            const nextCaret = phoneCaretPosition(formatted, digitsBeforeCaret + (insertedPrefix ? 1 : 0));
            current.setSelectionRange(nextCaret, nextCaret);
        });
    }

    return (
        <div className="field phone-field">
            <label htmlFor={id}>{label}</label>
            <div className="input-with-icon">
                <Icon name="phone" size={20} />
                <input
                    ref={inputRef}
                    id={id}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required={required}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${id}-error` : undefined}
                    placeholder={placeholder}
                    value={value}
                    onChange={handleChange}
                    onBlur={(event) => onChange(formatPhoneInput(event.target.value))}
                    onInvalid={(event) => {
                        event.preventDefault();
                        setError(event.currentTarget.value ? 'Укажите полный номер телефона.' : 'Укажите номер телефона.');
                        event.currentTarget.focus();
                    }}
                />
            </div>
            {error && <p id={`${id}-error`} className="field-error" role="alert">{error}</p>}
        </div>
    );
}
