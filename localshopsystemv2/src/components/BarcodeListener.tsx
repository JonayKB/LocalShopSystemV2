import { RefObject, useContext, useEffect, useRef } from 'react';
import { MainContext } from './MainContextProvider';

interface BarcodeListenerProps {
    handleBarcodeScan: (code: string) => void;
    /** Si se indica, solo atiende a lecturas hechas con el cursor dentro de este elemento. */
    within?: RefObject<HTMLElement | null>;
}

const CODE = /^\d{5,20}$/;
/** Un lector teclea cada cifra en muy pocos milisegundos; una persona, no. */
const FAST_MS = 50;
/** Pausas así de cortas seguidas para dar por hecho que es el lector. */
const FAST_GAPS = 3;
/** Una pausa mayor separa la lectura de lo que se hubiera escrito antes a mano. */
const RUN_GAP_MS = 250;
/** En un campo numérico (cantidad, precio) nadie escribe tantas cifras: es un código, aunque llegue despacio. */
const LONG_NUMBER = 8;
/** Sin campo con el cursor también vale teclear el código a mano y pulsar Intro. */
const FORGET_MS = 10_000;

const TEXT_TYPES = new Set(['text', 'number', 'search', 'tel', 'email', 'url', 'password', 'date', 'time', 'month', '']);

type TextField = HTMLInputElement | HTMLTextAreaElement;

const fieldOf = (target: EventTarget | null): TextField | null =>
    target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && TEXT_TYPES.has(target.type))
        ? target
        : null;

/** Cambia el valor como si lo escribiera el usuario, para que React se entere. */
function setValue(field: TextField, value: string) {
    if (field.value === value) return;
    const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Lector de códigos de barras (se comporta como un teclado: cifras muy rápidas y un Intro).
 * Si el cursor está en un campo, el código no se queda escrito en él: se recupera lo que hubiera
 * antes de la lectura. El Intro del lector tampoco pulsa botones ni envía formularios.
 *
 * Un campo con data-barcode-entry admite además teclear el código a mano y pulsar Intro.
 */
const BarcodeListener: React.FC<BarcodeListenerProps> = ({ handleBarcodeScan, within }) => {
    const { token } = useContext(MainContext);
    const handler = useRef(handleBarcodeScan);
    handler.current = handleBarcodeScan;

    useEffect(() => {
        if (!token) return;
        /** Cifras seguidas, con el campo en el que caen y lo que tenía escrito antes de la primera. */
        const start = (field: TextField | null) => ({ digits: '', field, before: field?.value ?? '', fast: 0 });
        let typed = start(null); // todo lo tecleado sin otra tecla por medio
        let run = start(null); // solo la última ráfaga: si es el lector, el código es esto
        let last = 0;

        const reset = () => {
            typed = start(null);
            run = start(null);
        };

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.altKey || e.metaKey || e.key === 'Shift') return;
            if (within && !within.current?.contains(e.target as Node)) return;
            const now = performance.now();
            const gap = now - last;
            last = now;

            if (e.key === 'Enter') {
                const byHand = !typed.field || typed.field.hasAttribute('data-barcode-entry')
                    || (typed.field.type === 'number' && typed.digits.length >= LONG_NUMBER);
                const scan = run.fast >= FAST_GAPS && gap <= RUN_GAP_MS * 2 ? run
                    : byHand && gap <= FORGET_MS ? typed
                    : null;
                reset();
                if (scan && CODE.test(scan.digits)) {
                    e.preventDefault();
                    e.stopPropagation();
                    if (scan.field) setValue(scan.field, scan.before);
                    handler.current(scan.digits);
                }
                return;
            }

            if (!/^\d$/.test(e.key) || e.repeat) {
                reset();
                return;
            }

            const field = fieldOf(e.target);
            if (typed.digits === '' || field !== typed.field || gap > FORGET_MS) typed = start(field);
            if (run.digits === '' || field !== run.field || gap > RUN_GAP_MS) run = start(field);
            else if (gap <= FAST_MS) run.fast++;
            typed.digits += e.key;
            run.digits += e.key;

            if (run.field && run.fast >= FAST_GAPS) {
                // Es el lector: se deshace lo escrito y las cifras que faltan ya no llegan al campo.
                e.preventDefault();
                setValue(run.field, run.before);
            }
        };

        // En fase de captura: antes que el campo, el botón o el formulario que tenga el cursor.
        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [token, within]);

    return null;
};

/** Para zonas donde un código no significa nada: solo evita que se escriba en los campos. */
export const ignoreScan = () => undefined;

export default BarcodeListener;
