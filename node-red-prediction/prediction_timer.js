module.exports = function(RED) {

    function PredictionTimerNode(config) {
        RED.nodes.createNode(this,config);
        var node     = this;
        var context  = this.context();
        this.predConfig     = RED.nodes.getNode( config.predConfig );
        //setTimeout( function() { node.receive({ topic: "init" }); }, 250 );

        node.on('input', function(msg,send,done) {
            done();
        });
    }

    RED.nodes.registerType( "predictionTimer", PredictionTimerNode );
}
