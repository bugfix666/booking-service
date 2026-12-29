import Icon from '../Icon';
type FeedbackMessageProps = {
    message: string;
    variant: 'error' | 'success';
    className?: string;
};
export default function FeedbackMessage({ message, variant, className = '' }: FeedbackMessageProps) {
    if (!message)
        return null;
    const isError = variant === 'error';
    return <div className={`${className} ${isError ? 'is-error' : 'is-success'}`.trim()} role={isError ? 'alert' : 'status'}><Icon name={isError ? 'info' : 'check-circle'} size={18}/><span>{message}</span></div>;
}

