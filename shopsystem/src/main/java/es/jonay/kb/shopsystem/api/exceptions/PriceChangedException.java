package es.jonay.kb.shopsystem.api.exceptions;

/** El total que veía quien cobra ya no es el correcto: hay que revisar la cesta (HTTP 412). */
public class PriceChangedException extends RuntimeException {
    public PriceChangedException(String message) {
        super(message);
    }
}
