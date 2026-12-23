import React, { useContext, useEffect, useRef, useState } from 'react'
import { RotateCcw, Trash2, X } from 'lucide-react';
import { MainContext } from './MainContextProvider';
import Category from '../models/Category';
import Item from '../models/Item';
import ItemRepository from '../repositories/ItemRepository';
import ImageRespository from '../repositories/ImageRepository';
import Cropper, { Area } from 'react-easy-crop';
import getCroppedImg from '../utils/CropImage';
import { errorMessage } from '../utils/api';
import { showAlert, showConfirm } from '../utils/dialogs';
import BarcodeListener, { ignoreScan } from './BarcodeListener';
import ItemHistory from './ItemHistory';
import ModalPortal from './ModalPortal';
import PriceTiersEditor, { TierDraft, toDrafts, toTiers } from './PriceTiersEditor';



type Props = {
    onComplete?: () => void;
}

const AddItemComponent = (props: Props) => {
    const { openAddItemModal, categories, setOpenAddItemModal, token } = useContext(MainContext);
    const [item, setItem] = useState<Item | null>(openAddItemModal);
    const [imageUrl, setImageUrl] = useState<string>();
    const [croppingImage, setCroppingImage] = useState<File | null>(null);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area>();
    const [croppedImage, setCroppedImage] = useState<File | null>(null);
    const [crop, setCrop] = useState({ x: 0, y: 0 })
    const [zoom, setZoom] = useState(0.5)
    const [stockNote, setStockNote] = useState('');
    const [tiers, setTiers] = useState<TierDraft[]>([]);
    const form = useRef<HTMLFormElement>(null);
    const itemRepository = new ItemRepository();
    const imageRepository = new ImageRespository();

    useEffect(() => {
        setItem(openAddItemModal);
        setStockNote('');
        setCroppingImage(null);
        setCroppedAreaPixels(undefined);
        setCrop({ x: 0, y: 0 });
        setZoom(0.5);
        // Al abrir otro producto se descarta la foto anterior: nunca se reutiliza por error.
        setCroppedImage(null);
        setTiers(toDrafts(openAddItemModal?.priceTiers));
        setImageUrl(openAddItemModal?.image ? ImageRespository.url(openAddItemModal.image, 640) : undefined);
    }, [openAddItemModal]);

    const handleCropImage = async () => {
        if (!croppingImage || !croppedAreaPixels) return;
        const croppedImg = await getCroppedImg(
            URL.createObjectURL(croppingImage),
            croppedAreaPixels
        );
        setCroppingImage(null);
        setImageUrl(URL.createObjectURL(croppedImg));
        setCroppedImage(new File([croppedImg], `${item?.id + '_' + new Date().getTime()}.png`, { type: 'image/png' }));
    };


    const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        let code = formData.get('code') as string;
        if (item?.id !== undefined) {
            code = item?.id.toString() ?? code;
        }
        const category = formData.get('category') as string;
        const price = parseFloat(formData.get('price') as string);
        const name = formData.get('name') as string;
        let imageName = item?.image ?? '';
        if (croppedImage) {
            try {
                imageName = await imageRepository.uploadImage(croppedImage, token);
                setCroppedImage(null);
            } catch (error) {
                console.error('Error uploading image:', error);
                showAlert('No se pudo subir la imagen', { message: errorMessage(error, 'Inténtalo de nuevo.'), tone: 'error' });
                return;
            }
        }

        const isNew = !openAddItemModal?.name;
        const newItem: Item = {
            id: Number(code),
            name: name,
            price: price,
            categoryId: Number(category),
            image: imageName,
            stock: item?.stock ?? 0,
            bareMinimun: item?.bareMinimun ?? 0,
            net: item?.net ?? 0,
            ignoreStock: item?.ignoreStock ?? false,
            // Al editar se envía el stock con el que se abrió la ficha: si mientras tanto se
            // vendió algo, solo se aplica la diferencia que haya escrito el usuario.
            originalStock: isNew ? undefined : openAddItemModal?.stock ?? 0,
            stockNote: stockNote.trim() || undefined,
            priceTiers: toTiers(tiers),
        };
        if (newItem.id < 0 || newItem.name === '' || !(newItem.price > 0) || newItem.categoryId < 0 || newItem.net < 0) {
            showAlert('Faltan datos', { message: 'Hacen falta el nombre, la categoría y un precio de venta mayor que 0.', tone: 'error' });
            return;
        }
        itemRepository.addItem(newItem, token)
            .then(() => {
                setOpenAddItemModal(null);
                props.onComplete && props.onComplete();
                showAlert('Producto guardado', { message: `«${newItem.name}» se ha guardado correctamente.`, tone: 'success' });
            })
            .catch((error) => {
                console.error('Error adding item:', error);
                showAlert('No se pudo guardar el producto', { message: errorMessage(error, 'Inténtalo de nuevo.'), tone: 'error' });
            });


    }
    /** «Borrar» solo lo quita de la venta: así no se pierden sus ventas ni su historial. */
    const setHidden = async (target: Item, hidden: boolean) => {
        if (hidden && !await showConfirm(`¿Borrar «${target.name}»?`, {
            message: 'Dejará de salir en Nueva venta. Sus ventas y su historial se conservan, y puedes recuperarlo cuando quieras en Productos › Borrados.',
            confirmLabel: 'Borrar producto',
        })) return;
        try {
            await (hidden ? itemRepository.hide(target.id) : itemRepository.restore(target.id));
            setOpenAddItemModal(null);
            props.onComplete?.();
            if (!hidden) showAlert('Producto recuperado', { message: `«${target.name}» vuelve a estar a la venta.`, tone: 'success' });
        } catch (error) {
            showAlert(hidden ? 'No se pudo borrar el producto' : 'No se pudo recuperar el producto', { message: errorMessage(error, 'Inténtalo de nuevo.'), tone: 'error' });
        }
    };

    if (item === null) {
        return null;
    }

    const isNew = !openAddItemModal?.name;
    const lockedCode = !!item.id || item.id === 0;

    return (
        <ModalPortal>
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={isNew ? 'Nuevo producto' : 'Editar producto'}>
            <div className="modal-card" style={{ maxWidth: isNew ? 580 : 760 }}>
                <button
                    className="btn-icon modal-close"
                    onClick={() => { setOpenAddItemModal(null) }}
                    aria-label="Cerrar"
                    type="button"
                >
                    <X size={18} strokeWidth={2} />
                </button>
                <h2>{isNew ? 'Nuevo producto' : 'Editar producto'}</h2>
                {openAddItemModal?.hidden && <p className="page-sub">Este producto está borrado: no sale en Nueva venta.</p>}

                <form ref={form} onSubmit={onSubmit}>
                    <BarcodeListener handleBarcodeScan={ignoreScan} within={form} />
                    <div className="form-grid">
                        <div className="field">
                            <label htmlFor="code">Código</label>
                            <input
                                className="input"
                                type="text"
                                value={item.id.toString()}
                                readOnly
                                disabled={lockedCode}
                                placeholder="Código del producto"
                                name="code"
                                id="code"
                                required
                            />
                        </div>
                        <div className="field">
                            <label htmlFor="category">Categoría</label>
                            <select
                                className="select"
                                style={{ textTransform: 'capitalize' }}
                                name="category"
                                id="category"
                                value={item.categoryId}
                                onChange={(e) => setItem(prev => prev ? { ...prev, categoryId: Number(e.target.value) } : null)}
                            >
                                {Array.isArray(categories) &&
                                    categories.map((cat: Category) => (
                                        <option key={cat.id} value={cat.id}>
                                            {cat.name}
                                        </option>
                                    ))}
                            </select>
                        </div>

                        <div className="field span-2">
                            <label htmlFor="name">Nombre</label>
                            <input
                                className="input"
                                type="text"
                                value={item.name ?? ''}
                                placeholder="Nombre del producto"
                                onChange={(e) => setItem(prev => prev ? { ...prev, name: e.target.value } : null)}
                                name="name"
                                id="name"
                                required
                            />
                        </div>

                        <div className="field">
                            <label htmlFor="price">Precio de venta (€)</label>
                            <input
                                className="input"
                                type="number"
                                min="0"
                                step="0.01"
                                value={item.price ?? 0}
                                onChange={(e) => {
                                    const value = parseFloat(e.target.value);
                                    setItem(prev => prev ? { ...prev, price: isNaN(value) || value < 0 ? 0 : value } : null);
                                }}
                                name="price"
                                id="price"
                                required
                            />
                            <span className="field-hint">IGIC incluido</span>
                        </div>
                        <div className="field">
                            <label htmlFor="net">Precio de coste (€)</label>
                            <input
                                className="input"
                                type="number"
                                min="0"
                                step="0.01"
                                value={item.net ?? 0}
                                onChange={(e) => {
                                    const value = parseFloat(e.target.value);
                                    setItem(prev => prev ? { ...prev, net: isNaN(value) || value < 0 ? 0 : value } : null);
                                }}
                                name="net"
                                id="net"
                                required
                            />
                            <span className="field-hint">Lo que te cuesta a ti, sin IGIC</span>
                        </div>

                        <PriceTiersEditor tiers={tiers} price={item.price ?? 0} onChange={setTiers} />

                        <div className="field">
                            <label htmlFor="stock">{isNew ? 'Stock inicial' : 'Stock actual'}</label>
                            <input
                                className="input"
                                type="number"
                                min="0"
                                step="1"
                                value={item.stock ?? 0}
                                onChange={(e) => {
                                    const value = parseInt(e.target.value);
                                    if (!isNaN(value) && value >= 0) {
                                        setItem(prev => prev ? { ...prev, stock: value } : null);
                                    }
                                }}
                                name="stock"
                                id="stock"
                                required
                            />
                        </div>
                        {!isNew && item.stock !== (openAddItemModal?.stock ?? 0) && (
                            <div className="field span-2">
                                <label htmlFor="stockNote">Motivo del cambio de stock</label>
                                <input
                                    className="input"
                                    id="stockNote"
                                    maxLength={255}
                                    placeholder="Recuento, rotura, regalo… (queda en el historial)"
                                    value={stockNote}
                                    onChange={(e) => setStockNote(e.target.value)}
                                />
                                <span className="field-hint">
                                    Se registrará un ajuste de {(item.stock ?? 0) - (openAddItemModal?.stock ?? 0) > 0 ? '+' : ''}
                                    {(item.stock ?? 0) - (openAddItemModal?.stock ?? 0)} uds. Para mercancía nueva usa mejor «Stock › Entrada».
                                </span>
                            </div>
                        )}
                        <div className="field">
                            <label htmlFor="bareMinimun">Stock mínimo</label>
                            <input
                                className="input"
                                type="number"
                                step="1"
                                value={item.bareMinimun ?? 0}
                                onChange={(e) => {
                                    const value = parseInt(e.target.value);
                                    if (!isNaN(value) && value >= 0) {
                                        setItem(prev => prev ? { ...prev, bareMinimun: value } : null);
                                    }
                                }}
                                name="bareMinimun"
                                id="bareMinimun"
                                required
                            />
                        </div>

                        <label className="check span-2">
                            <input
                                type="checkbox"
                                checked={item.ignoreStock ?? false}
                                onChange={(e) => {
                                    const checked = e.target.checked;
                                    setItem(prev => prev ? { ...prev, ignoreStock: checked } : null);
                                }}
                                name="ignoreStock"
                                id="ignoreStock"
                            />
                            Ignorar el control de stock de este producto
                        </label>

                        <div className="field span-2">
                            <label htmlFor="image">Imagen</label>
                            <input
                                className="input"
                                type="file"
                                accept="image/*"
                                onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                        setCroppingImage(file);
                                        setCrop({ x: 0, y: 0 });
                                        setZoom(1);
                                    } else {
                                        setCroppingImage(null);
                                        setImageUrl(undefined);
                                    }
                                }}
                                name="image"
                                id="image"
                            />
                            {croppingImage ? (
                                <div>
                                    <div className="crop-box" style={{ marginTop: 12 }}>
                                        <Cropper
                                            image={URL.createObjectURL(croppingImage)}
                                            crop={crop}
                                            zoom={zoom}
                                            aspect={1}
                                            onCropChange={setCrop}
                                            onZoomChange={setZoom}
                                            onCropComplete={(croppedArea, croppedAreaPixels) => {
                                                setCroppedAreaPixels(croppedAreaPixels);
                                            }}
                                            style={{
                                                cropAreaStyle: {
                                                    border: '2px dashed var(--accent)',
                                                    borderRadius: 6,
                                                },
                                            }}
                                        />
                                    </div>
                                    <button type="button" className="btn btn-sm" style={{ marginTop: 12 }} onClick={handleCropImage}>
                                        Aplicar recorte
                                    </button>
                                </div>
                            ) : (
                                imageUrl && <img className="preview" src={imageUrl} alt="Vista previa" style={{ marginTop: 12 }} />
                            )}
                        </div>
                    </div>

                    {!isNew && <ItemHistory itemId={item.id} token={token} />}

                    <div className="modal-actions">
                        {!isNew && openAddItemModal && (openAddItemModal.hidden ? (
                            <button type="button" className="btn is-first" onClick={() => setHidden(openAddItemModal, false)}>
                                <RotateCcw size={16} /> Recuperar
                            </button>
                        ) : (
                            <button type="button" className="btn btn-danger is-first" onClick={() => setHidden(openAddItemModal, true)}>
                                <Trash2 size={16} /> Borrar
                            </button>
                        ))}
                        <button type="button" className="btn" onClick={() => setOpenAddItemModal(null)}>
                            Cancelar
                        </button>
                        <button type="submit" className="btn btn-primary">
                            Guardar producto
                        </button>
                    </div>
                </form>
            </div>
        </div>
        </ModalPortal>
    )
}

export default AddItemComponent
