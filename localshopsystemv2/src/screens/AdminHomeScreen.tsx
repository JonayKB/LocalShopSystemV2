import React, { useContext, useEffect, useState } from 'react';
import { MainContext } from '../components/MainContextProvider';
import { Link, useNavigate } from 'react-router-dom';
import CategoryRepository from '../repositories/CategoryRepository';
import Selector from '../components/Selector';
import ItemSearcher from '../components/ItemSearcher';
import BarcodeListener from '../components/BarcodeListener';
import PageHeader from '../components/PageHeader';
import Item from '../models/Item';
import ItemRepository from '../repositories/ItemRepository';
import { showAlert } from '../utils/dialogs';
import CashRepository from '../repositories/CashRepository';
import QuickButtons from '../components/QuickButtons';

type Props = {}

const AdminHomeScreen = (props: Props) => {
  const { token, categories, setCategories, setOpenBasket, addItemToBasket, setOpenAddItemModal } = useContext(MainContext);
  const navigate = useNavigate();
  const categoryRepository = new CategoryRepository();
  const itemRepository = new ItemRepository();

  useEffect(() => {
    async function fetchCategories() {
      const categoriesLocal = await categoryRepository.getCategories(token)
      if (categoriesLocal) {
        setCategories(categoriesLocal);
      }
    }
    if (!token) {
      navigate('/admin/login');
    } else {
      fetchCategories();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, navigate]);

  // Vender no exige tener la caja abierta, pero esas ventas no entran en el cierre: se recuerda.
  const [cashClosed, setCashClosed] = useState(false);
  useEffect(() => {
    if (token) {
      new CashRepository().current().then(c => setCashClosed(c.session === null)).catch(() => undefined);
    }
  }, [token]);

  const handleBarcodeScan = async (code: string) => {
    if (!token) {
      return;
    }

    const item = await itemRepository.getItemById(code, token);
    if (item) {
      addItemToBasket(item);
      setOpenBasket(true);
    } else {
      await showAlert('Producto no registrado', {
        message: `El código ${code} no está en el sistema. Dalo de alta para poder venderlo.`,
        confirmLabel: 'Continuar',
      });
      setOpenAddItemModal({ id: Number(code), name: '', price: 0, categoryId: 0, image: '' } as Item);
    }
  };

  function onItemClick(item: Item) {
    addItemToBasket(item);
  }

  return (
    <>
      <PageHeader
        title="Nueva venta"
        sub="Escanea un código de barras, busca un producto o navega por categorías."
        actions={cashClosed && <Link className="btn btn-sm" to="/admin/today-cash">Caja sin abrir · Abrir caja</Link>}
      />
      <BarcodeListener handleBarcodeScan={handleBarcodeScan} />
      <ItemSearcher onItemClickProp={onItemClick}>
        <QuickButtons />
        <Selector categories={categories} token={token} />
      </ItemSearcher>
    </>
  );
};

export default AdminHomeScreen;
