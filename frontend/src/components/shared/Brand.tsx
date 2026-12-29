import { Link } from 'react-router-dom';
import Icon from '../Icon';
type BrandProps = {
    className?: string;
    markClassName?: string;
    copyClassName?: string;
    label?: string;
};
export default function Brand({ className = 'brand', markClassName = 'brand-mark', copyClassName = 'brand-text', label = 'ОНЛАЙН-ЗАПИСЬ' }: BrandProps) {
    return (<Link className={className} to="/" aria-label="Ритм — главная">
      <span className={markClassName}><Icon name="calendar-check" size={21}/></span>
      <span className={copyClassName}><strong>ритм</strong><small>{label}</small></span>
    </Link>);
}

