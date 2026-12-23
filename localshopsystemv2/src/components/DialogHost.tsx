import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import ModalPortal from './ModalPortal';
import { DialogRequest, dialogStore } from '../utils/dialogs';

const ICONS = { info: Info, success: CircleCheck, error: CircleAlert, danger: TriangleAlert };

/** Pinta los avisos y confirmaciones de utils/dialogs. */
const DialogHost = () => {
    const dialog = useSyncExternalStore(dialogStore.subscribe, dialogStore.current);
    useEffect(() => () => dialogStore.clear(), []);
    return dialog && <Dialog key={dialog.id} dialog={dialog} />;
};

const Dialog = ({ dialog: d }: { dialog: DialogRequest }) => {
    const card = useRef<HTMLDivElement>(null);
    const Icon = ICONS[d.tone];
    const close = (accepted: boolean) => dialogStore.close(d.id, accepted);

    // El foco entra en el modal y, al cerrarlo, vuelve a donde estaba.
    useEffect(() => {
        const previous = document.activeElement;
        // En una pregunta, el primer botón es Cancelar: un Intro sin querer no borra nada.
        card.current?.querySelector('button')?.focus();
        return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
    }, []);

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') {
            e.stopPropagation();
            close(false);
        } else if (e.key === 'Tab') {
            // El tabulador no sale del modal.
            const buttons = Array.from(card.current?.querySelectorAll('button') ?? []);
            const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
            e.preventDefault();
            buttons[(at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
        }
    };

    return (
        <ModalPortal>
            <div className="modal-backdrop is-dialog" onKeyDown={onKeyDown}>
                <div ref={card} className={`modal-card dialog is-${d.tone}`} role="alertdialog" aria-modal="true"
                    aria-labelledby="dialog-title" aria-describedby={d.message ? 'dialog-message' : undefined}>
                    <span className="dialog-icon" aria-hidden="true"><Icon size={24} strokeWidth={1.9} /></span>
                    <div>
                        <h2 id="dialog-title">{d.title}</h2>
                        {d.message && <p id="dialog-message">{d.message}</p>}
                    </div>
                    <div className="modal-actions">
                        {d.cancelLabel && <button type="button" className="btn" onClick={() => close(false)}>{d.cancelLabel}</button>}
                        <button type="button" className={`btn ${d.tone === 'danger' ? 'btn-danger-solid' : 'btn-primary'}`} onClick={() => close(true)}>
                            {d.confirmLabel}
                        </button>
                    </div>
                </div>
            </div>
        </ModalPortal>
    );
};

export default DialogHost;
