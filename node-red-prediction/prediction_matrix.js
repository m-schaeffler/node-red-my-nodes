module.exports = function(RED) {

    function PredictionMatrixNode(config) {
        RED.nodes.createNode(this,config);
        var node = this;
        this.contextStore = config.contextStore ?? "none";
        this.data = {};
        node.status( "" );
        if( node.contextStore !== "none" )
        {
            node.context.get( "data", node.contextStore, function(err,value)
            {
                if( err )
                {
                    node.error( err );
                }
                else
                {
                    //console.log( "context read", value );
                    if( value !== undefined )
                    {
                        node.data = value;
                    }
                }
            } );
        }

        node.on('input', function(msg,send,done) {
            done();
        });
    }

    RED.nodes.registerType( "predictionMatrix", PredictionMatrixNode );
}
