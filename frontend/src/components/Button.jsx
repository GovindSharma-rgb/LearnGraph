export function Button({ children, className = '', variant = 'secondary', ...props }) {
  return <button className={`ui-button ui-button-${variant} ${className}`} {...props}>{children}</button>;
}
