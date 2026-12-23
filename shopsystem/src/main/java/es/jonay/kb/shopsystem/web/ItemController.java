package es.jonay.kb.shopsystem.web;

import org.springframework.web.bind.annotation.RequestParam;
import es.jonay.kb.shopsystem.api.dto.PriceChangeDto;
import es.jonay.kb.shopsystem.api.dto.StockMovementDto;
import es.jonay.kb.shopsystem.service.InventoryService;
import es.jonay.kb.shopsystem.service.PricingService;

import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import es.jonay.kb.shopsystem.api.dto.ItemDto;
import es.jonay.kb.shopsystem.service.ItemService;

@RestController
@RequestMapping("items")
public class ItemController {
    private final ItemService itemService;
    private final PricingService pricing;
    private final InventoryService inventory;

    public ItemController(ItemService itemService, PricingService pricing, InventoryService inventory) {
        this.itemService = itemService;
        this.pricing = pricing;
        this.inventory = inventory;
    }

    @GetMapping("/")
    public List<ItemDto> getAll() {
        return itemService.findAll();
    }

    @GetMapping("/{id}")
    public Optional<ItemDto> getById(@PathVariable(name = "id") final Long id) {
        return itemService.findById(id);
    }

    /** Botones rápidos de la pantalla de venta. */
    @GetMapping("/quick")
    public List<ItemDto> quick() {
        return itemService.findQuick();
    }

    /** Lista completa de botones rápidos (ids de producto), en orden. Sustituye a la anterior. */
    @PutMapping("/quick")
    public List<ItemDto> setQuick(@RequestBody List<Long> ids) {
        return itemService.setQuick(ids);
    }

    @GetMapping("/categories/{categoryId}")
    public List<ItemDto> getByCategoryId(@PathVariable(name = "categoryId") final Long categoryId) {
        return itemService.findByCategoryId(categoryId);
    }

    @GetMapping("/trades/{tradeID}")
    public List<ItemDto> getByTradeId(@PathVariable(name = "tradeID") final Long tradeId) {
        return itemService.findByTradeId(tradeId);
    }

    @PostMapping("/")
    public ItemDto save(@RequestBody ItemDto entity) {
        return itemService.save(entity);
    }

    @PutMapping("/")
    public ItemDto update(@RequestBody ItemDto entity) {
        return itemService.update(entity);
    }

    /** «Borra» el producto: deja de salir al vender. Conserva su historial y se puede recuperar. */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> hide(@PathVariable(name = "id") final Long id) {
        itemService.setHidden(id, true);
        return ResponseEntity.noContent().build();
    }

    /** Vuelve a poner a la venta un producto «borrado». */
    @PutMapping("/{id}/restore")
    public ResponseEntity<Void> restore(@PathVariable(name = "id") final Long id) {
        itemService.setHidden(id, false);
        return ResponseEntity.noContent().build();
    }

    /** Historial de precios de venta y costes, del cambio más reciente al más antiguo. */
    @GetMapping("/{id}/price-history")
    public List<PriceChangeDto> priceHistory(@PathVariable(name = "id") final Long id) {
        return pricing.historyOf(id);
    }

    /** Movimientos de stock del producto, del más reciente al más antiguo. */
    @GetMapping("/{id}/stock-movements")
    public Page<StockMovementDto> stockMovements(@PathVariable(name = "id") final Long id,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return inventory.forItem(id, page, size);
    }

    /** Listado por nombre. hidden = true devuelve solo los productos «borrados»; sin él, solo los demás. */
    @GetMapping("/{page}/{size}")
    public Page<ItemDto> findByNameContainingIgnoreCase(String name,
            @PathVariable(name = "page") int page,
            @PathVariable(name = "size") int size,
            String sortBy,
            boolean ascending,
            @RequestParam(defaultValue = "false") boolean hidden) {
        return itemService.findByNameContainingIgnoreCase(name, page, size, sortBy, ascending, hidden);
    }

    @GetMapping("{categoryId}/{page}/{size}")
    public Page<ItemDto> findByCategoryId(@PathVariable(name = "categoryId") Long categoryId,
            @PathVariable(name = "page") int page,
            @PathVariable(name = "size") int size,
            String sortBy,
            boolean ascending,
            String name,
            @RequestParam(defaultValue = "false") boolean hidden) {
        return itemService.findByCategoryId(name, page, size, sortBy, ascending, categoryId, hidden);
    }
}
