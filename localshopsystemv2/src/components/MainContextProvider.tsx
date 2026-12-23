import React, { Dispatch, ReactNode, SetStateAction, useCallback, useEffect, useState, createContext } from 'react';
import { getAccessToken, TOKENS_CHANGED_EVENT } from '../utils/authStorage';
import Category from '../models/Category';
import Item from '../models/Item';
import { addItem, loadSale, Sale, saveSale } from '../utils/basket';

type Props = {
    children: ReactNode;
};

interface MainContextType {
    categories: Category[];
    setCategories: Dispatch<SetStateAction<Category[]>>;
    token: string | null;
    setToken: Dispatch<SetStateAction<string | null>>;
    /** Venta en curso. Se guarda en el navegador: sobrevive a recargas y reinicios. */
    sale: Sale;
    setSale: Dispatch<SetStateAction<Sale>>;
    openBasket: boolean;
    setOpenBasket: Dispatch<SetStateAction<boolean>>;
    openAddItemModal: Item | null;
    setOpenAddItemModal: Dispatch<SetStateAction<Item | null>>;
    /** Suma una unidad del producto. */
    addItemToBasket: (item: Item) => void;
}
export const MainContext = createContext<MainContextType>({} as MainContextType);

const MainContextProvider = (props: Props) => {
    const [categories, setCategories] = useState<Category[]>([]);
    const [token, setToken] = useState<string | null>(() => getAccessToken());
    // Si el interceptor renueva el token (o cierra la sesión), el contexto se entera.
    useEffect(() => {
        const sync = () => setToken(getAccessToken());
        window.addEventListener(TOKENS_CHANGED_EVENT, sync);
        return () => window.removeEventListener(TOKENS_CHANGED_EVENT, sync);
    }, []);
    const [sale, setSale] = useState<Sale>(loadSale);
    useEffect(() => saveSale(sale), [sale]);
    const [openBasket, setOpenBasket] = useState(false);
    const [openAddItemModal, setOpenAddItemModal] = useState<Item | null>(null);

    const addItemToBasket = useCallback((item: Item) => setSale(prev => addItem(prev, item)), []);

    const contextValues = {
        categories,
        setCategories,
        token,
        setToken,
        sale,
        setSale,
        openBasket,
        setOpenBasket,
        openAddItemModal,
        setOpenAddItemModal,
        addItemToBasket,
    };

    return <MainContext.Provider value={contextValues}>{props.children}</MainContext.Provider>;
};

export default MainContextProvider;
