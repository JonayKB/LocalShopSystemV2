package es.jonay.kb.shopsystem.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.Set;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import es.jonay.kb.shopsystem.api.dto.ItemDto;
import es.jonay.kb.shopsystem.api.mappers.ItemMapper;
import es.jonay.kb.shopsystem.model.entities.Category;
import es.jonay.kb.shopsystem.model.entities.Item;
import es.jonay.kb.shopsystem.model.entities.PriceTier;
import es.jonay.kb.shopsystem.model.entities.StockMovementType;
import es.jonay.kb.shopsystem.model.repository.ICategoryRepository;
import es.jonay.kb.shopsystem.model.repository.IItemRepository;

@Service
public class ItemService {
    /** Campos por los que se puede ordenar el listado (evita errores 500 con valores raros). */
    private static final Set<String> SORTABLE = Set.of("name", "id", "stock", "price", "cost", "bareMinimun",
            "category");
    private static final int MAX_PAGE_SIZE = 200;
    static final int MAX_QUICK = 40;

    private final IItemRepository itemRepository;
    private final ICategoryRepository categoryRepository;
    private final ImageUsageGuard imageUsageGuard;
    private final InventoryService inventory;
    private final PricingService pricing;

    public ItemService(ImageUsageGuard imageUsageGuard, IItemRepository itemRepository, ICategoryRepository categoryRepository, InventoryService inventory, PricingService pricing) {
        this.imageUsageGuard = imageUsageGuard;
        this.itemRepository = itemRepository;
        this.categoryRepository = categoryRepository;
        this.inventory = inventory;
        this.pricing = pricing;
    }

    @Transactional(readOnly = true)
    public List<ItemDto> findAll() {
        return itemRepository.findAllWithCategory().stream().map(ItemMapper.INSTANCE::toItemDto).toList();
    }

    @Transactional(readOnly = true)
    public Optional<ItemDto> findById(Long id) {
        return itemRepository.findById(id).map(ItemMapper.INSTANCE::toItemDto);
    }

    @Transactional(readOnly = true)
    public List<ItemDto> findByCategoryId(Long categoryId) {
        return itemRepository.findByCategoryId(categoryId).stream().map(ItemMapper.INSTANCE::toItemDto).toList();
    }

    @Transactional(readOnly = true)
    public List<ItemDto> findByTradeId(Long tradeId) {
        return itemRepository.findByTradesId(tradeId).stream().map(ItemMapper.INSTANCE::toItemDto).toList();
    }

    /**
     * Alta o edición (el panel usa el mismo formulario): si el código ya existe se edita
     * conservando su historial de precios y movimientos; si no, se crea.
     */
    @Transactional
    public ItemDto save(ItemDto itemDto) {
        if (itemDto.getId() != null && itemRepository.existsById(itemDto.getId())) {
            return update(itemDto);
        }
        validate(itemDto);
        imageUsageGuard.checkForItem(itemDto.getId(), null, itemDto.getImage());

        Item item = new Item();
        item.setId(itemDto.getId());
        applyFields(item, itemDto);
        item.setPrice(PricingService.money(itemDto.getPrice(), "El precio de venta"));
        item.setCost(PricingService.money(itemDto.getNet() == null ? java.math.BigDecimal.ZERO : itemDto.getNet(),
                "El coste"));
        item.setStock(0);
        item = itemRepository.save(item);
        pricing.initial(item, "Alta del producto");

        int initialStock = itemDto.getStock() == null ? 0 : itemDto.getStock();
        if (initialStock != 0) {
            Item locked = inventory.lock(item.getId());
            inventory.apply(locked, initialStock > 0 ? StockMovementType.OPENING_BALANCE : StockMovementType.ADJUSTMENT,
                    initialStock, null, null, "Stock inicial al dar de alta el producto");
            item = locked;
        }
        return ItemMapper.INSTANCE.toItemDto(item);
    }

    /** Edita un producto existente. Precio/coste y stock dejan rastro en sus historiales. */
    @Transactional
    public ItemDto update(ItemDto itemDto) {
        if (itemDto.getId() == null) {
            throw new IllegalArgumentException("Falta el código del producto");
        }
        validate(itemDto);
        Item item = inventory.lock(itemDto.getId());
        imageUsageGuard.checkForItem(item.getId(), item.getImage(), itemDto.getImage());
        applyFields(item, itemDto);
        pricing.change(item, itemDto.getPrice(),
                itemDto.getNet() == null ? item.getCost() : itemDto.getNet(), "Edición de la ficha del producto");
        if (itemDto.getStock() != null) {
            String note = itemDto.getStockNote() != null && !itemDto.getStockNote().isBlank() ? itemDto.getStockNote()
                    : "Ajuste manual desde la ficha del producto";
            if (itemDto.getOriginalStock() != null) {
                inventory.apply(item, StockMovementType.ADJUSTMENT, itemDto.getStock() - itemDto.getOriginalStock(),
                        null, null, note);
            } else {
                inventory.adjustTo(item, itemDto.getStock(), note);
            }
        }
        return ItemMapper.INSTANCE.toItemDto(itemRepository.save(item));
    }

    private void applyFields(Item item, ItemDto dto) {
        item.setName(dto.getName().trim());
        item.setCategory(categoryOf(dto.getCategoryId()));
        item.setImage(dto.getImage() == null || dto.getImage().isBlank() ? null : dto.getImage().trim());
        item.setBareMinimun(dto.getBareMinimun() == null ? 0 : dto.getBareMinimun());
        item.setIgnoreStock(Boolean.TRUE.equals(dto.getIgnoreStock()));
        if (dto.getPriceTiers() != null) {
            List<PriceTier> tiers = tiers(dto);
            if (!sameTiers(tiers, item.getPriceTiers())) {
                item.getPriceTiers().clear();
                item.getPriceTiers().addAll(tiers);
            }
        }
    }

    /** Tramos ordenados por cantidad. Cada uno tiene que salir más barato que comprar por separado. */
    private static List<PriceTier> tiers(ItemDto dto) {
        BigDecimal price = PricingService.money(dto.getPrice(), "El precio de venta");
        List<PriceTier> out = new ArrayList<>();
        Set<Integer> quantities = new HashSet<>();
        for (PriceTier t : dto.getPriceTiers()) {
            if (t == null || t.minQuantity() == null || t.minQuantity() < 2 || t.minQuantity() > 10_000) {
                throw new IllegalArgumentException("El precio por cantidad necesita al menos 2 unidades");
            }
            if (t.kind() == null) {
                throw new IllegalArgumentException("Indica si el precio por cantidad es por unidad o por el pack");
            }
            if (!quantities.add(t.minQuantity())) {
                throw new IllegalArgumentException("Hay dos precios para la misma cantidad (" + t.minQuantity() + ")");
            }
            BigDecimal amount = PricingService.money(t.price(), "El precio por cantidad");
            BigDecimal normal = t.kind() == PriceTier.Kind.PACK ? price.multiply(BigDecimal.valueOf(t.minQuantity())) : price;
            if (amount.signum() == 0 || amount.compareTo(normal) >= 0) {
                throw new IllegalArgumentException("El precio para " + t.minQuantity()
                        + " unidades debe ser menor que el normal (" + CashService.euros(normal) + ")");
            }
            out.add(new PriceTier(t.minQuantity(), t.kind(), amount));
        }
        out.sort(Comparator.comparing(PriceTier::minQuantity));
        return out;
    }

    private static boolean sameTiers(List<PriceTier> a, List<PriceTier> b) {
        return List.copyOf(a).equals(b.stream()
                .map(t -> new PriceTier(t.minQuantity(), t.kind(), t.price().setScale(2, RoundingMode.HALF_UP))).toList());
    }

    /** Botones rápidos de «Vender», en su orden. */
    @Transactional(readOnly = true)
    public List<ItemDto> findQuick() {
        return itemRepository.findByHiddenFalseAndQuickPositionNotNullOrderByQuickPositionAscIdAsc().stream()
                .map(ItemMapper.INSTANCE::toItemDto).toList();
    }

    /** Sustituye los botones rápidos por estos productos, en este orden. */
    @Transactional
    public List<ItemDto> setQuick(List<Long> ids) {
        if (ids == null || ids.contains(null) || new HashSet<>(ids).size() != ids.size()) {
            throw new IllegalArgumentException("La lista de botones rápidos no es válida");
        }
        if (ids.size() > MAX_QUICK) {
            throw new IllegalArgumentException("Puedes tener como máximo " + MAX_QUICK + " botones rápidos");
        }
        for (Long id : ids) {
            if (!itemRepository.existsById(id)) {
                throw new NoSuchElementException("Producto no encontrado: " + id);
            }
        }
        // Con UPDATE directos: guardar el producto entero podría pisar el stock de una venta simultánea.
        itemRepository.clearQuickPositions();
        for (int i = 0; i < ids.size(); i++) {
            itemRepository.setQuickPosition(ids.get(i), i + 1);
        }
        return findQuick();
    }

    private Category categoryOf(Long categoryId) {
        if (categoryId == null) {
            return null;
        }
        return categoryRepository.findById(categoryId)
                .orElseThrow(() -> new IllegalArgumentException("La categoría " + categoryId + " no existe"));
    }

    private static void validate(ItemDto dto) {
        if (dto.getId() == null || dto.getId() < 0) {
            throw new IllegalArgumentException("El código del producto no es válido");
        }
        if (dto.getName() == null || dto.getName().isBlank()) {
            throw new IllegalArgumentException("El nombre del producto es obligatorio");
        }
        if (dto.getBareMinimun() != null && dto.getBareMinimun() < 0) {
            throw new IllegalArgumentException("El stock mínimo no puede ser negativo");
        }
        PricingService.money(dto.getPrice(), "El precio de venta");
        if (dto.getNet() != null) {
            PricingService.money(dto.getNet(), "El coste");
        }
    }

    /**
     * «Borra» un producto ({@code hidden = true}) o lo recupera. No se elimina nada: solo deja de
     * salir en los listados, los botones rápidos y los avisos de stock.
     */
    @Transactional
    public void setHidden(Long id, boolean hidden) {
        if (itemRepository.setHidden(id, hidden) == 0) {
            throw new NoSuchElementException("Producto no encontrado: " + id);
        }
    }

    @Transactional(readOnly = true)
    public Page<ItemDto> findByNameContainingIgnoreCase(String name, Integer page, Integer size, String sortBy,
            boolean ascending, boolean hidden) {
        return itemRepository.findByHiddenAndNameContainingIgnoreCase(hidden, name == null ? "" : name,
                pageable(page, size, sortBy, ascending)).map(ItemMapper.INSTANCE::toItemDto);
    }

    @Transactional(readOnly = true)
    public Page<ItemDto> findByCategoryId(String name, int page, int size, String sortBy, boolean ascending,
            Long categoryId, boolean hidden) {
        Pageable pageable = pageable(page, size, sortBy, ascending);
        String n = name == null ? "" : name;
        if (categoryId == null) {
            return itemRepository.findByHiddenAndNameContainingIgnoreCase(hidden, n, pageable)
                    .map(ItemMapper.INSTANCE::toItemDto);
        }
        return itemRepository.findByHiddenAndCategoryIdAndNameContainingIgnoreCase(hidden, categoryId, n, pageable)
                .map(ItemMapper.INSTANCE::toItemDto);
    }

    private static Pageable pageable(Integer page, Integer size, String sortBy, boolean ascending) {
        String field = sortBy == null || sortBy.isBlank() ? "name" : sortBy;
        if (!SORTABLE.contains(field)) {
            throw new IllegalArgumentException("No se puede ordenar por " + sortBy);
        }
        int p = page == null ? 0 : Math.max(0, page);
        int s = size == null ? 20 : Math.max(1, Math.min(size, MAX_PAGE_SIZE));
        Sort.Direction direction = ascending ? Sort.Direction.ASC : Sort.Direction.DESC;
        // Por categoría: según su nombre y, dentro de cada una, por el del producto.
        Sort sort = field.equals("category") ? Sort.by(direction, "category.name").and(Sort.by("name"))
                : Sort.by(direction, field);

        return PageRequest.of(p, s, sort.and(Sort.by("id")));
    }
}
