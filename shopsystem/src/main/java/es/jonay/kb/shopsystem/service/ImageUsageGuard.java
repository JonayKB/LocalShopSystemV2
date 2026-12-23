package es.jonay.kb.shopsystem.service;

import java.util.Objects;
import java.util.Set;

import org.springframework.stereotype.Component;

import es.jonay.kb.shopsystem.api.exceptions.ImageInUseException;
import es.jonay.kb.shopsystem.model.repository.ICategoryRepository;
import es.jonay.kb.shopsystem.model.repository.IItemRepository;
import es.jonay.kb.shopsystem.model.repository.INewsRepository;
import es.jonay.kb.shopsystem.model.repository.ISiteHeaderRepository;
import es.jonay.kb.shopsystem.model.repository.ISiteSectionRepository;

/**
 * Garantiza que una imagen pertenece a un único producto, categoría, noticia o sección de la portada: un producto
 * no puede tener la foto de una categoría (ni de otro producto) y viceversa.
 * Solo se comprueba cuando la imagen cambia, para no bloquear la edición de
 * registros antiguos que ya compartieran foto.
 */
@Component
public class ImageUsageGuard {
    private final IItemRepository itemRepository;
    private final ICategoryRepository categoryRepository;
    private final INewsRepository newsRepository;
    private final ISiteSectionRepository sectionRepository;
    private final ISiteHeaderRepository headerRepository;

    public ImageUsageGuard(IItemRepository itemRepository, ICategoryRepository categoryRepository,
            INewsRepository newsRepository, ISiteSectionRepository sectionRepository,
            ISiteHeaderRepository headerRepository) {
        this.itemRepository = itemRepository;
        this.categoryRepository = categoryRepository;
        this.newsRepository = newsRepository;
        this.sectionRepository = sectionRepository;
        this.headerRepository = headerRepository;
    }

    public void checkForItem(Long itemId, String currentImage, String newImage) {
        if (isBlank(newImage) || Objects.equals(currentImage, newImage)) {
            return;
        }
        if (categoryRepository.existsByImage(newImage)) {
            throw new ImageInUseException("La imagen ya la usa una categoría. Sube una foto distinta para el producto.");
        }
        if (newsRepository.existsByImage(newImage)) {
            throw new ImageInUseException("La imagen ya la usa una noticia. Sube una foto distinta para el producto.");
        }
        checkNotInSite(newImage, 0L);
        boolean usedByOtherItem = itemId == null
                ? itemRepository.existsByImage(newImage)
                : itemRepository.existsByImageAndIdNot(newImage, itemId);
        if (usedByOtherItem) {
            throw new ImageInUseException("La imagen ya la usa otro producto. Sube una foto distinta.");
        }
    }

    public void checkForCategory(Long categoryId, String currentImage, String newImage) {
        if (isBlank(newImage) || Objects.equals(currentImage, newImage)) {
            return;
        }
        if (itemRepository.existsByImage(newImage)) {
            throw new ImageInUseException("La imagen ya la usa un producto. Sube una foto distinta para la categoría.");
        }
        if (newsRepository.existsByImage(newImage)) {
            throw new ImageInUseException("La imagen ya la usa una noticia. Sube una foto distinta para la categoría.");
        }
        checkNotInSite(newImage, 0L);
        boolean usedByOtherCategory = categoryId == null
                ? categoryRepository.existsByImage(newImage)
                : categoryRepository.existsByImageAndIdNot(newImage, categoryId);
        if (usedByOtherCategory) {
            throw new ImageInUseException("La imagen ya la usa otra categoría. Sube una foto distinta.");
        }
    }

    public void checkForNews(Long newsId, String currentImage, String newImage) {
        if (isBlank(newImage) || Objects.equals(currentImage, newImage)) {
            return;
        }
        if (itemRepository.existsByImage(newImage) || categoryRepository.existsByImage(newImage)) {
            throw new ImageInUseException("La imagen ya la usa un producto o una categoría. Sube una foto distinta.");
        }
        checkNotInSite(newImage, 0L);
        boolean usedByOtherNews = newsId == null
                ? newsRepository.existsByImage(newImage)
                : newsRepository.existsByImageAndIdNot(newImage, newsId);
        if (usedByOtherNews) {
            throw new ImageInUseException("La imagen ya la usa otra noticia. Sube una foto distinta.");
        }
    }

    /** Foto de la portada: {@code sectionId} 0 = la cabecera (o una sección nueva). */
    public void checkForSite(long sectionId, Set<String> currentImages, String newImage) {
        if (isBlank(newImage) || currentImages.contains(newImage)) {
            return;
        }
        if (itemRepository.existsByImage(newImage) || categoryRepository.existsByImage(newImage)
                || newsRepository.existsByImage(newImage)) {
            throw new ImageInUseException(
                    "La imagen ya la usa un producto, una categoría o una noticia. Sube una foto distinta.");
        }
        checkNotInSite(newImage, sectionId);
    }

    private void checkNotInSite(String image, long exceptSection) {
        if (headerRepository.existsByImage(image) || sectionRepository.countUsingImage(image, exceptSection) > 0) {
            throw new ImageInUseException("La imagen ya se usa en la portada de la web. Sube una foto distinta.");
        }
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
