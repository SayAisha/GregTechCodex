class EngineError extends Error {
    constructor(message, ref) {
        super(message);

        this.name = "EngineError";
        this.ref = ref;
    }
}

export default EngineError;
