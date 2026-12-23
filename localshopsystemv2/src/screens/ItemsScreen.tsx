import React, { useContext, useEffect } from 'react';
import { Plus } from 'lucide-react';
import { MainContext } from '../components/MainContextProvider';
import { useNavigate } from 'react-router-dom';
import ItemSearcher from '../components/ItemSearcher';
import PageHeader from '../components/PageHeader';
import CategoryManager from '../components/CategoryManager';
import CategoryRepository from '../repositories/CategoryRepository';
import ItemRepository from '../repositories/ItemRepository';
import BarcodeListener from '../components/BarcodeListener';
import Item from '../models/Item';
import { errorMessage } from '../utils/api';
import { showAlert } from '../utils/dialogs';

type Props = {}

const blankItem = (id: number): Item => ({
  categoryId: 0,
  image: '',
  name: '',
  price: 0,
  id,
  stock: 0,
  bareMinimun: 0,
  net: 0,
  ignoreStock: false,
});

const ItemsScreen = (props: Props) => {
  const { token, setOpenAddItemModal, setCategories } = useContext(MainContext);
  const navigate = useNavigate();

  useEffect(() => {
    if (!token) {
      navigate('/admin/login');
      return;
    }
    // La ficha de producto necesita las categorías cargadas
    new CategoryRepository().getCategories(token).then(list => list && setCategories(list)).catch(() => undefined);
  }, [token, navigate, setCategories]);

  /** Abre la ficha del producto leído o, si no existe, el alta con su código ya puesto. */
  const handleBarcodeScan = async (code: string) => {
    try {
      const item = await new ItemRepository().getItemById(code, token);
      // Con una ficha ya abierta no se cambia: se perdería lo que se esté escribiendo.
      setOpenAddItemModal(open => open ?? (item || blankItem(Number(code))));
    } catch (e) {
      showAlert('No se pudo buscar el producto', { message: errorMessage(e, 'Inténtalo de nuevo.'), tone: 'error' });
    }
  };

  return (
    <>
      <BarcodeListener handleBarcodeScan={handleBarcodeScan} />
      <PageHeader
        eyebrow="Gestión"
        title="Productos"
        sub="Escanea un producto, o búscalo y pulsa sobre él, para editar su precio, stock o imagen, o para borrarlo. Si el código no existe, podrás darlo de alta. Más abajo puedes crear y editar categorías."
        actions={
          <button
            className="btn btn-primary"
            onClick={() => setOpenAddItemModal(blankItem(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER)))}
          >
            <Plus size={17} /> Añadir producto
          </button>
        }
      />
      <ItemSearcher showAll onItemClickProp={(item) => setOpenAddItemModal(item)} onItemMenu={(item) => setOpenAddItemModal(item)} />
      <CategoryManager />
    </>
  );
};

export default ItemsScreen;
